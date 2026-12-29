from dataclasses import dataclass
from typing import Literal, Protocol

JobState = Literal["queued", "processing", "succeeded", "failed", "cancelled", "awaiting_worker"]


@dataclass(frozen=True)
class EnqueuedJob:
    job_id: str
    queue_name: str
    idempotency_key: str
    state: JobState
    detail: str


class JobQueuePort(Protocol):
    """Async background job boundary (backed by Redis/ARQ once worker service is active)."""

    async def enqueue(self, queue_name: str, idempotency_key: str) -> EnqueuedJob: ...


class UnconfiguredJobQueue:
    """Honest fallback when Redis/ARQ is unavailable — never reports fake completion."""

    async def enqueue(self, queue_name: str, idempotency_key: str) -> EnqueuedJob:
        return EnqueuedJob(
            job_id=idempotency_key,
            queue_name=queue_name,
            idempotency_key=idempotency_key,
            state="awaiting_worker",
            detail="Background worker (Redis/ARQ) is not configured in this environment yet.",
        )
