import time
from collections import defaultdict, deque

from app.core.errors import ApiAppError


class SlidingWindowRateLimiter:
    """Bounded in-memory sliding-window rate limiter per logical bucket key.

    Note: for multi-replica production deployments swap to a Redis-backed limiter
    using the same `check(key, limit, window_seconds)` interface.
    """

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, *, limit: int, window_seconds: int = 60) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        bucket = self._hits[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= limit:
            raise ApiAppError(
                code="RATE_LIMITED",
                message="Too many requests. Please wait a moment before trying again.",
                status_code=429,
                retryable=True,
            )
        bucket.append(now)

    def reset(self) -> None:
        self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()
