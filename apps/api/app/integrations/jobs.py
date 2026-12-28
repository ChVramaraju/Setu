"""Background job dispatcher with Redis-ready contract and honest inline fallback."""

import asyncio
import json
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger("jobs")

QUEUE_KEY = "setu:jobs:queue"
RESULT_PREFIX = "setu:jobs:results:"
AUDIO_PREFIX = "setu:jobs:audio:"
TERMINAL_JOB_STATUSES = frozenset({"audio_generated", "completed", "failed"})

_RELEASE_LOCK_LUA = """
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
"""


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
            import redis  # noqa: F401

            return True
        except ImportError:
            return False

    def _connect(self) -> Any:
        import redis.asyncio as aioredis

        return aioredis.from_url(  # type: ignore[no-untyped-call]
            self._settings.redis_url, decode_responses=True
        )

    async def acquire_lock(
        self,
        lock_key: str,
        owner_token: str,
        *,
        ttl_seconds: int = 120,
    ) -> bool:
        """Best-effort atomic Redis SET NX EX lock to prevent duplicate concurrent jobs."""
        if not self.redis_ready:
            return True
        client = self._connect()
        try:
            acquired = await client.set(lock_key, owner_token, nx=True, ex=ttl_seconds)
            return bool(acquired)
        except Exception as exc:
            logger.warning(
                "redis lock unavailable",
                extra={"context": {"errorType": type(exc).__name__}},
            )
            return False
        finally:
            await client.aclose()

    async def release_lock(self, lock_key: str, owner_token: str) -> None:
        if not self.redis_ready:
            return
        client = self._connect()
        try:
            await client.eval(_RELEASE_LOCK_LUA, 1, lock_key, owner_token)
        except Exception as exc:
            logger.warning(
                "redis lock release failed",
                extra={"context": {"errorType": type(exc).__name__}},
            )
        finally:
            await client.aclose()

    async def enqueue(self, job_type: str, payload: dict[str, Any]) -> EnqueuedJob:
        job_id = str(uuid.uuid4())
        now_iso = datetime.now(UTC).isoformat()
        if self.redis_ready:
            client: Any | None = None
            try:
                client = self._connect()
                await client.set(
                    f"{RESULT_PREFIX}{job_id}",
                    json.dumps(
                        {
                            "jobId": job_id,
                            "jobType": job_type,
                            "status": "queued",
                            "attempt": 0,
                            "enqueuedAt": now_iso,
                        }
                    ),
                    ex=3600,
                )
                await client.rpush(
                    QUEUE_KEY,
                    json.dumps(
                        {
                            "jobId": job_id,
                            "jobType": job_type,
                            "payload": payload,
                            "attempt": 0,
                            "enqueuedAt": now_iso,
                        }
                    ),
                )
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
            finally:
                if client is not None:
                    await client.aclose()
        return EnqueuedJob(
            job_id=job_id,
            job_type=job_type,
            mode="inline-fallback",
            enqueued_at=now_iso,
        )

    async def wait_for_result(
        self,
        job_id: str,
        *,
        timeout_seconds: float = 25.0,
        poll_interval: float = 0.25,
    ) -> dict[str, Any] | None:
        if not self.redis_ready:
            return None
        loop = asyncio.get_running_loop()
        deadline = loop.time() + max(0.5, timeout_seconds)
        client = self._connect()
        try:
            while loop.time() < deadline:
                raw = await client.get(f"{RESULT_PREFIX}{job_id}")
                if raw:
                    parsed = json.loads(raw)
                    if isinstance(parsed, dict) and parsed.get("status") in TERMINAL_JOB_STATUSES:
                        return parsed
                await asyncio.sleep(poll_interval)
            return None
        finally:
            await client.aclose()

    async def consume_ephemeral_audio(self, job_id: str) -> dict[str, Any] | None:
        """Read and immediately delete short-TTL generated audio payload from Redis."""
        if not self.redis_ready:
            return None
        client = self._connect()
        try:
            key = f"{AUDIO_PREFIX}{job_id}"
            raw = await client.get(key)
            if not raw:
                return None
            await client.delete(key)
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else None
        finally:
            await client.aclose()

    async def update_job_result(
        self,
        job_id: str,
        payload: dict[str, Any],
        *,
        ttl_seconds: int = 3600,
    ) -> None:
        if not self.redis_ready:
            return
        client = self._connect()
        try:
            await client.set(f"{RESULT_PREFIX}{job_id}", json.dumps(payload), ex=ttl_seconds)
        finally:
            await client.aclose()
