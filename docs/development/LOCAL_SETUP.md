# Local Development Setup

## Prerequisites

- **Node.js `22.12+`** (production uses `22.x`)
- **pnpm `10.26.0`** (`corepack enable` or npm global install)
- **Python `3.13`** (`>=3.13,<3.14`)
- **uv** (`https://docs.astral.sh/uv/`) for fast reproducible Python dependency management
- **Docker** *(optional — needed only if running local Redis for async workers and StoryWorld narration)*

## 1. Install Frontend Dependencies & Start Web App

From the repository root:

```powershell
pnpm install --frozen-lockfile
```

Create `apps/web/.env.local` (never commit `.env*` files):

```text
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_ANON_KEY=<your-publishable-or-anon-key>
WEB_APP_URL=http://localhost:3000
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
NEXT_PUBLIC_ENABLE_LIVE_API=true
```

Start the dev server:

```powershell
pnpm dev:web
```

- Opening `http://localhost:3000/demo` works **with zero credentials**.
- Authenticated `/app/*` requires `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and the FastAPI server below.

## 2. Install & Start FastAPI Backend (`apps/api`)

```powershell
cd apps/api
uv sync
```

Create `apps/api/.env` (never commit):

```text
APP_ENV=development
APP_NAME=setu-api
CORS_ORIGINS=http://localhost:3000,http://localhost:3010
SUPABASE_URL=https://<your-project-ref>.supabase.co
SUPABASE_ANON_KEY=<your-publishable-or-anon-key>
JWT_AUDIENCE=authenticated
SARVAM_API_KEY=<your-server-side-sarvam-key>
REDIS_URL=redis://127.0.0.1:6379/0
# DATABASE_URL intentionally optional (PostgREST + caller JWT is primary)
```

Start the API:

```powershell
uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify `http://127.0.0.1:8000/health/live` (`200`) and `http://127.0.0.1:8000/health/ready` (`200 ready`).

## 3. Optional Local Redis & Background Worker

```powershell
docker run -d --name setu-redis -p 127.0.0.1:6379:6379 redis:8-alpine
cd apps/api
uv run python -m app.worker
```

You should see: `Setu worker listening on setu:jobs:queue`.
Without Redis, `story_processing` and `document_extraction` fall back inline, while StoryWorld `narration_generation` requires Redis + `setu-worker`.

## Troubleshooting
- **Windows long-path warnings:** Keep worktrees short-pathed; `pnpm-lock.yaml` is the canonical lockfile.
- **Clock skew `401` right after login:** FastAPI allows `JWT_LEEWAY_SECONDS = 10` and the BFF waits up to `10s` for bounded `iat`/`nbf` drift (`<=15s`).
- **Missing `SARVAM_API_KEY`:** Core portal loads normally; AI routes report explicit fallback sources instead of faking live responses.
