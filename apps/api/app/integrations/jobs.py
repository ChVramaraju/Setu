"""Background job dispatcher with Redis-ready contract and honest inline fallback."""

import json
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger("jobs")


@dataclass(frozen=True)
class EnqueuedJob:
    job_id: str
    job_type: str
    mode: str
    enqueued_at: str


class JobDispatcher:
    """Dispatches async tasks to Redis when REDIS_URL + redis library are available."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    @property
    def redis_ready(self) -> bool:
        if not self._settings.redis_configured:
            return False
        try:
            import redis  # type: ignore[import-not-found]  # noqa: F401

            return True
        except ImportError:
            return False

    async def enqueue(self, job_type: str, payload: dict[str, Any]) -> EnqueuedJob:
        job_id = str(uuid.uuid4())
        now_iso = datetime.now(UTC).isoformat()
        if self.redis_ready:
            try:
                import redis.asyncio as aioredis  # type: ignore[import-not-found]

                client = aioredis.from_url(self._settings.redis_url, decode_responses=True)
                await client.rpush(
                    "setu:jobs:queue",
                    json.dumps(
                        {
                            "jobId": job_id,
                            "jobType": job_type,
                            "payload": payload,
                            "enqueuedAt": now_iso,
                        }
                    ),
                )
                await client.aclose()
                return EnqueuedJob(
                    job_id=job_id,
                    job_type=job_type,
                    mode="redis-queue",
                    enqueued_at=now_iso,
                )
            except Exception as exc:
                logger.warning(
                    "redis enqueue unavailable; using inline execution",
                    extra={"context": {"jobType": job_type, "errorType": type(exc).__name__}},
                )
        return EnqueuedJob(
            job_id=job_id,
            job_type=job_type,
            mode="inline-fallback",
            enqueued_at=now_iso,
        )
