"""Optional Redis queue worker entrypoint for Setu async processing jobs.

Consumes jobs from Redis key `setu:jobs:queue` when `REDIS_URL` and the `redis`
package are installed. Exits cleanly with instructions when unconfigured.
"""

import asyncio
import json
import sys

from app.core.config import get_settings
from app.core.logging import configure_logging, get_logger

logger = get_logger("worker")


async def run_worker() -> int:
    settings = get_settings()
    configure_logging(settings.log_level)
    if not settings.redis_configured:
        logger.info("REDIS_URL is not configured; inline fallback remains active.")
        return 0
    try:
        import redis.asyncio as aioredis  # type: ignore[import-not-found]
    except ImportError:
        logger.warning("Python package 'redis' is not installed; install it to run the worker.")
        return 1

    client = aioredis.from_url(settings.redis_url, decode_responses=True)
    logger.info("Setu worker listening on setu:jobs:queue")
    try:
        while True:
            item = await client.blpop("setu:jobs:queue", timeout=5)
            if not item:
                continue
            _, raw = item
            try:
                job = json.loads(raw)
                logger.info(
                    "dequeued job",
                    extra={
                        "context": {
                            "jobId": job.get("jobId"),
                            "jobType": job.get("jobType"),
                        }
                    },
                )
            except json.JSONDecodeError:
                logger.warning("skipped malformed queue payload")
    except asyncio.CancelledError:
        pass
    finally:
        await client.aclose()
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(run_worker()))
