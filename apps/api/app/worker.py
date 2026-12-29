"""Redis queue worker entrypoint for Setu async StoryWorld & Document processing jobs.

Consumes jobs from `setu:jobs:queue` when `REDIS_URL` and `redis` are configured.
Tracks job state in `setu:jobs:results:{jobId}`, supports bounded retries (max 3),
and pushes exhausted jobs to `setu:jobs:dead_letter`. Never logs PII, JWTs, audio bytes,
or document text.
"""

import asyncio
import base64
import json
import sys
from datetime import UTC, datetime
from typing import Any

from app.core.config import Settings, get_settings
from app.core.errors import ApiAppError
from app.core.logging import configure_logging, get_logger
from app.domain.documents import extract_document_locally
from app.domain.storyworld import build_faithful_storyboard_draft
from app.integrations.sarvam import BULBUL_MODEL, SarvamProvider

logger = get_logger("worker")

QUEUE_KEY = "setu:jobs:queue"
DEAD_LETTER_KEY = "setu:jobs:dead_letter"
RESULT_PREFIX = "setu:jobs:results:"
AUDIO_PREFIX = "setu:jobs:audio:"
MAX_RETRIES = 3
EPHEMERAL_AUDIO_TTL_SECONDS = 300


class PermanentJobError(RuntimeError):
    """Non-retryable job failure (sent directly to dead-letter without burning retries)."""

    def __init__(self, error_code: str, message: str) -> None:
        super().__init__(message)
        self.error_code = error_code


def _build_sarvam_provider(settings: Settings) -> SarvamProvider:
    return SarvamProvider(settings.sarvam_api_key, base_url=settings.sarvam_base_url)


async def _execute_job_payload(
    client: Any,
    job_id: str,
    job_type: str,
    payload: dict[str, Any],
) -> tuple[dict[str, Any], str]:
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
        return (
            {
                "mediaMode": "motion-illustrated-fallback",
                "isGeneratedVideo": False,
                "sceneCount": len(scenes),
            },
            "completed",
        )
    if job_type == "document_extraction":
        file_name = str(payload.get("fileName") or "document.txt")
        text = str(payload.get("textPreview") or "")
        ext = extract_document_locally(file_name, text, source_label="worker-local-extraction")
        return (
            {
                "category": ext["category"],
                "dateCount": (
                    len(ext["detectedDates"]) if isinstance(ext["detectedDates"], list) else 0
                ),
                "amountCount": (
                    len(ext["detectedAmounts"]) if isinstance(ext["detectedAmounts"], list) else 0
                ),
                "source": ext["source"],
            },
            "completed",
        )
    if job_type == "narration_generation":
        if payload.get("consentRecorded") is not True:
            raise PermanentJobError(
                "CONSENT_REQUIRED",
                "Narrator consent is required before generating story narration.",
            )
        text = str(payload.get("text") or "").strip()
        if not text:
            raise PermanentJobError("EMPTY_TTS_TEXT", "Story narration text is empty.")
        language_code = str(payload.get("language") or "en-IN").strip() or "en-IN"
        output_codec = str(payload.get("outputAudioCodec") or "wav").strip().lower() or "wav"
        settings = get_settings()
        sarvam = _build_sarvam_provider(settings)
        if not sarvam.configured:
            raise PermanentJobError(
                "PROVIDER_NOT_CONFIGURED",
                "SARVAM_API_KEY is not configured for the worker.",
            )
        try:
            tts = await sarvam.synthesize(
                text,
                language_code=language_code,
                pace=0.95,
                output_audio_codec=output_codec,
            )
        except ApiAppError as exc:
            if not exc.retryable:
                raise PermanentJobError(exc.code, exc.message) from exc
            raise
        audio_b64 = str(tts.get("audioBase64") or "")
        try:
            raw_bytes = base64.b64decode(audio_b64, validate=True)
        except Exception as exc:
            raise PermanentJobError(
                "PROVIDER_INVALID_AUDIO", "Provider returned invalid base64 audio."
            ) from exc
        if len(raw_bytes) <= 44:
            raise RuntimeError("Provider returned empty or truncated audio output.")

        mime_type = str(tts.get("mimeType") or f"audio/{output_codec}")
        provider_name = str(tts.get("provider") or BULBUL_MODEL)
        speaker_name = str(tts.get("speaker") or "")
        # Store generated audio ephemerally in a short-TTL Redis key so the API can
        # persist it to private Supabase Storage under the caller's RLS scope without
        # placing JWTs in Redis. NEVER mark status='completed' before persistence succeeds.
        await client.set(
            f"{AUDIO_PREFIX}{job_id}",
            json.dumps(
                {
                    "jobId": job_id,
                    "audioBase64": audio_b64,
                    "mimeType": mime_type,
                    "byteLength": len(raw_bytes),
                    "provider": provider_name,
                    "speaker": speaker_name,
                    "requestId": tts.get("requestId"),
                    "latencyMs": tts.get("latencyMs"),
                }
            ),
            ex=EPHEMERAL_AUDIO_TTL_SECONDS,
        )
        return (
            {
                "storyId": str(payload.get("storyId") or ""),
                "sceneId": str(payload.get("sceneId") or ""),
                "provider": provider_name,
                "speaker": speaker_name,
                "mimeType": mime_type,
                "byteLength": len(raw_bytes),
                "requestId": tts.get("requestId"),
                "latencyMs": tts.get("latencyMs"),
                "audioReady": True,
                "persisted": False,
            },
            "audio_generated",
        )
    raise PermanentJobError("UNSUPPORTED_JOB_TYPE", f"Unsupported job type: {job_type}")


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
        outcome, terminal_status = await _execute_job_payload(client, job_id, job_type, payload)
        await client.set(
            f"{RESULT_PREFIX}{job_id}",
            json.dumps(
                {
                    "jobId": job_id,
                    "jobType": job_type,
                    "status": terminal_status,
                    "attempt": attempt + 1,
                    "result": outcome,
                    "completedAt": datetime.now(UTC).isoformat(),
                }
            ),
            ex=3600,
        )
        logger.info(
            "job completed",
            extra={
                "context": {
                    "jobId": job_id,
                    "jobType": job_type,
                    "status": terminal_status,
                    "attempt": attempt + 1,
                }
            },
        )
        return terminal_status
    except Exception as exc:
        next_attempt = attempt + 1
        err_code = exc.error_code if isinstance(exc, PermanentJobError) else (
            exc.code if isinstance(exc, ApiAppError) else type(exc).__name__
        )
        is_permanent = isinstance(exc, PermanentJobError)
        if not is_permanent and next_attempt < MAX_RETRIES:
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
                        "errorCode": err_code,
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
                        "errorCode": err_code,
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
                    "errorCode": err_code,
                    "failedAt": datetime.now(UTC).isoformat(),
                }
            ),
            ex=3600,
        )
        logger.error(
            "job moved to dead letter queue",
            extra={
                "context": {
                    "jobId": job_id,
                    "jobType": job_type,
                    "attempt": next_attempt,
                    "errorCode": err_code,
                }
            },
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
