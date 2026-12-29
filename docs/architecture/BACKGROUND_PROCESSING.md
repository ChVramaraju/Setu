# Background Processing Architecture

Setu uses a lightweight **Redis + custom asyncio worker** (`apps/api/app/worker.py`) rather than ARQ or Celery, keeping memory usage around `~70 MB` on Railway while providing retries, dead-letter isolation, distributed locking, and zero JWT leakage.

## Queue Topology & Keys

| Redis Key | Type | TTL | Purpose |
| --- | --- | --- | --- |
| `setu:jobs:queue` | List | Persistent | FIFO job queue (`RPUSH` by API, `BLPOP timeout=3` by worker) |
| `setu:jobs:results:{jobId}` | String (JSON) | `3600s` | Job lifecycle state (`queued` → `in_progress` → `retrying` → `audio_generated` / `completed` / `failed`) |
| `setu:jobs:dead_letter` | List | Persistent | Exhausted (`>=3` attempts) or permanent failures (`PermanentJobError`) |
| `setu:jobs:audio:{jobId}` | String (JSON) | `300s` | Ephemeral base64 WAV output from `narration_generation`, consumed and deleted immediately by API |
| `setu:jobs:lock:story:{sid}:{step}` | String | `120s` | Atomic `SET NX EX` lock preventing duplicate concurrent retries (released via Lua compare-and-delete) |

## Supported Job Types

| `jobType` | Triggered By | Execution | Terminal Status |
| --- | --- | --- | --- |
| `story_processing` | `POST /families/{fid}/stories/{sid}/process` or `/retry` | Calls `build_faithful_storyboard_draft()` (3–4 faithful scenes, `motion-illustrated-fallback`, `isGeneratedVideo: false`) | `completed` |
| `document_extraction` | `POST /documents/extract-file` | Runs `extract_document_locally()` for structured category, date, and amount extraction metadata | `completed` |
| `narration_generation` | `POST /stories/{sid}/jobs/narration_generation/retry` | Verifies `consentRecorded === true`, calls Bulbul v4 Flash TTS, validates base64 audio (`>44` bytes), writes ephemeral Redis key (never marks DB `completed` until Storage upload succeeds!) | `audio_generated` → API uploads to `setu-storyworld` → DB `completed` |

## Retry & Dead-Letter Semantics

- `MAX_RETRIES = 3`.
- Transient exceptions re-enqueue to `setu:jobs:queue` with incremented `attempt` and status `retrying`.
- Non-retryable errors raise `PermanentJobError` (`CONSENT_REQUIRED`, `EMPTY_TTS_TEXT`, `PROVIDER_NOT_CONFIGURED`, `PROVIDER_INVALID_AUDIO`, `UNSUPPORTED_JOB_TYPE`) and route directly to `setu:jobs:dead_letter` without burning retries.
- **No silent fake completion:** For narration, `worker.py` emits `audio_generated` (`persisted: false`); only after `vault.py` consumes `setu:jobs:audio:{jobId}` and persists bytes to `setu-storyworld` under the caller's JWT does `story_processing_jobs.status` become `completed`.

## Live Production Evidence (`setu-worker` `2c27f8e6`)

```text
21:03:04  Setu worker listening on setu:jobs:queue
21:09:48  job completed  jobType=document_extraction     status=completed        attempt=1
21:19:23  job completed  jobType=story_processing        status=completed        attempt=1
21:19:44  job completed  jobType=narration_generation    status=audio_generated  attempt=1
21:28:02  job completed  jobType=document_extraction     status=completed        attempt=1
```

## Inline Fallback
When `REDIS_URL` is unset (e.g., minimalist local dev), `JobDispatcher.enqueue()` returns `mode="inline-fallback"` for `story_processing` / `document_extraction`; **`narration_generation` explicitly requires Redis + `setu-worker`** so it never stalls silently.

See [docs/integrations/REDIS_AND_WORKERS.md](../integrations/REDIS_AND_WORKERS.md).
