import time
from collections import defaultdict, deque

from app.core.errors import ApiAppError


class SlidingWindowRateLimiter:
    """Bounded in-memory sliding-window rate limiter per logical bucket key.

    Note: for multi-replica production deployments swap to a Redis-backed limiter
    using the same `check(key, limit, window_seconds)` interface.
    """

    def __init__(self, *, max_keys: int = 10_000) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._max_keys = max_keys
        self._checks = 0

    def _evict_stale(self, now: float, window_seconds: int) -> None:
        cutoff = now - window_seconds
        empty_keys = [k for k, q in self._hits.items() if not q or q[-1] <= cutoff]
        for k in empty_keys:
            del self._hits[k]
        if len(self._hits) > self._max_keys:
            for k in list(self._hits.keys())[: len(self._hits) - self._max_keys]:
                del self._hits[k]

    def check(self, key: str, *, limit: int, window_seconds: int = 60) -> None:
        now = time.monotonic()
        self._checks += 1
        if self._checks % 256 == 0 or len(self._hits) > self._max_keys:
            self._evict_stale(now, window_seconds)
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
