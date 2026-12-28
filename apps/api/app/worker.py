"""Redis queue worker entrypoint for Setu async StoryWorld & Document processing jobs.

Consumes jobs from `setu:jobs:queue` when `REDIS_URL` and `redis` are configured.
Tracks job state in `setu:jobs:results:{jobId}`, supports bounded retries (max 3),
and pushes exhausted jobs to `setu:jobs:dead_letter`. Never logs PII or document text.
"""

import asyncio
import json
import sys
from datetime import UTC, datetime
from typing import Any

from app.core.config import get_settings
from app.core.logging import configure_logging, get_logger
from app.domain.documents import extract_document_locally
from app.domain.storyworld import build_faithful_storyboard_draft

logger = get_logger("worker")

QUEUE_KEY = "setu:jobs:queue"
DEAD_LETTER_KEY = "setu:jobs:dead_letter"
RESULT_PREFIX = "setu:jobs:results:"
MAX_RETRIES = 3


def _execute_job_payload(job_type: str, payload: dict[str, Any]) -> dict[str, Any]:
    if payload.get("forceFailOnce") and int(payload.get("_attempt", 0)) == 0:
        raise RuntimeError("Simulated transient failure for retry verification.")
    if job_type == "story_processing":
        title = str(payload.get("title") or "Family Story")
        narrator = str(payload.get("narratorName") or "Family Elder")
        transcript = str(payload.get("transcript") or "")
        scenes = build_faithful_storyboard_draft(
            title=title,
            narrator_name=narrator,
            original_transcript=transcript,
            english_translation=str(payload.get("translation") or "") or None,
        )
        return {
            "mediaMode": "motion-illustrated-fallback",
            "isGeneratedVideo": False,
            "sceneCount": len(scenes),
        }
    if job_type == "document_extraction":
        file_name = str(payload.get("fileName") or "document.txt")
        text = str(payload.get("textPreview") or "")
        ext = extract_document_locally(file_name, text, source_label="worker-local-extraction")
        return {
            "category": ext["category"],
            "dateCount": len(ext["detectedDates"]) if isinstance(ext["detectedDates"], list) else 0,
            "amountCount": (
                len(ext["detectedAmounts"]) if isinstance(ext["detectedAmounts"], list) else 0
            ),
            "source": ext["source"],
        }
    raise ValueError(f"Unsupported job type: {job_type}")


async def process_one_job(client: Any, raw: str) -> str:
    try:
        job = json.loads(raw)
    except json.JSONDecodeError:
        logger.warning("skipped malformed queue payload")
        return "malformed"

    job_id = str(job.get("jobId") or "unknown")
    job_type = str(job.get("jobType") or "unknown")
    payload = dict(job.get("payload") or {})
    attempt = int(job.get("attempt", 0))
    payload["_attempt"] = attempt

    try:
        await client.set(
            f"{RESULT_PREFIX}{job_id}",
            json.dumps(
                {
                    "jobId": job_id,
                    "jobType": job_type,
                    "status": "in_progress",
                    "attempt": attempt + 1,
                    "updatedAt": datetime.now(UTC).isoformat(),
                }
            ),
            ex=3600,
        )
        outcome = _execute_job_payload(job_type, payload)
        await client.set(
            f"{RESULT_PREFIX}{job_id}",
            json.dumps(
                {
                    "jobId": job_id,
                    "jobType": job_type,
                    "status": "completed",
                    "attempt": attempt + 1,
                    "result": outcome,
                    "completedAt": datetime.now(UTC).isoformat(),
                }
            ),
            ex=3600,
        )
        logger.info(
            "job completed",
            extra={"context": {"jobId": job_id, "jobType": job_type, "attempt": attempt + 1}},
        )
        return "completed"
    except Exception as exc:
        next_attempt = attempt + 1
        if next_attempt < MAX_RETRIES:
            job["attempt"] = next_attempt
            await client.rpush(QUEUE_KEY, json.dumps(job))
            await client.set(
                f"{RESULT_PREFIX}{job_id}",
                json.dumps(
                    {
                        "jobId": job_id,
                        "jobType": job_type,
                        "status": "retrying",
                        "attempt": next_attempt,
                        "errorType": type(exc).__name__,
                        "updatedAt": datetime.now(UTC).isoformat(),
                    }
                ),
                ex=3600,
            )
            logger.warning(
                "job requeued for retry",
                extra={
                    "context": {
                        "jobId": job_id,
                        "jobType": job_type,
                        "attempt": next_attempt,
                        "errorType": type(exc).__name__,
                    }
                },
            )
            return "retrying"
        await client.rpush(DEAD_LETTER_KEY, json.dumps(job))
        await client.set(
            f"{RESULT_PREFIX}{job_id}",
            json.dumps(
                {
                    "jobId": job_id,
                    "jobType": job_type,
                    "status": "failed",
                    "attempt": next_attempt,
                    "errorType": type(exc).__name__,
                    "failedAt": datetime.now(UTC).isoformat(),
                }
            ),
            ex=3600,
        )
        logger.error(
            "job moved to dead letter queue",
            extra={"context": {"jobId": job_id, "jobType": job_type, "attempt": next_attempt}},
        )
        return "failed"


async def run_worker(*, max_jobs: int | None = None) -> int:
    settings = get_settings()
    configure_logging(settings.log_level)
    if not settings.redis_configured:
        logger.info("REDIS_URL is not configured; inline fallback remains active.")
        return 0
    try:
        import redis.asyncio as aioredis
    except ImportError:
        logger.warning("Python package 'redis' is not installed; install it to run the worker.")
        return 1

    client: Any = aioredis.from_url(  # type: ignore[no-untyped-call]
        settings.redis_url, decode_responses=True
    )
    logger.info("Setu worker listening on setu:jobs:queue")
    processed = 0
    try:
        while max_jobs is None or processed < max_jobs:
            item = await client.blpop(QUEUE_KEY, timeout=3)
            if not item:
                continue
            _, raw = item
            await process_one_job(client, raw)
            processed += 1
    except asyncio.CancelledError:
        pass
    finally:
        await client.aclose()
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(run_worker()))
