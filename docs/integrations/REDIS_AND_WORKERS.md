# Redis & Workers Integration

Setu runs **Redis `8.2.13`** on Railway (`setu-redis`) strictly over **private internal networking** (`redis.railway.internal`; public TCP proxy disabled) with an attached persistent volume (`redis-volume`).

## Connecting Services
- **`setu-api` (`apps/api/app/integrations/jobs.py`):** Enqueues jobs (`RPUSH setu:jobs:queue`), acquires/releases atomic `SET NX EX` locks, polls `setu:jobs:results:{jobId}` (bounded `25s` timeout for narration), consumes & deletes `setu:jobs:audio:{jobId}`, and reports `"redisQueue": true` in `/api/v1/system/capabilities`.
- **`setu-worker` (`apps/api/app/worker.py`):** Started via `python -m app.worker` (`apps/api/railway.worker.json`, no public domain, no HTTP healthcheck). Blocks on `BLPOP setu:jobs:queue 3`, logs `"Setu worker listening on setu:jobs:queue"`, retries transient failures up to `MAX_RETRIES = 3`, and sends exhausted or `PermanentJobError` jobs to `setu:jobs:dead_letter`.

## Why Redis Carries No JWTs
To minimize blast radius, worker payloads never contain user JWTs, cookies, or refresh tokens. When `narration_generation` finishes, `setu-worker` stores the WAV bytes under `setu:jobs:audio:{jobId}` (`300s` TTL). `setu-api` reads and deletes that key and persists the WAV to private `setu-storyworld` Storage under the caller's verified JWT.

## Observability Signals
- API readiness/capabilities check: `providers.redisQueue === true`
- Worker healthy startup log: `Setu worker listening on setu:jobs:queue`
- Worker job completion logs: `jobId`, `jobType`, `status`, `attempt` (zero PII, zero transcripts, zero audio bytes)

See [docs/architecture/BACKGROUND_PROCESSING.md](../architecture/BACKGROUND_PROCESSING.md).
