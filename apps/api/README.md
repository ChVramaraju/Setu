# Setu API & Worker (`setu-api` / `setu-worker`)

FastAPI application server and Redis background worker for **Setu** — live at [https://setu-api-production-2cac4a1a.up.railway.app](https://setu-api-production-2cac4a1a.up.railway.app) ([`/health/live`](https://setu-api-production-2cac4a1a.up.railway.app/health/live) · [`/health/ready`](https://setu-api-production-2cac4a1a.up.railway.app/health/ready)).

## Implemented Stack (Verified from `pyproject.toml`)
- **Python `3.13`**, **FastAPI `0.168.5`**, **Uvicorn `0.58.0`**, **Pydantic `2.14.4`**, **pydantic-settings `2.16.4`**
- **HTTPX `0.29.0`**, **PyJWT `[crypto]` `2.15.1`** (`ES256`/`RS256` JWKS verification), **python-multipart `0.0.37`**, **pypdf `6.21.4`**
- **redis `6.4.0`** (custom asyncio queue worker — no ARQ/Celery)
- **SQLAlchemy `2.1.10`** / **asyncpg `0.32.0`** (optional direct-PG mode; **PostgREST + caller JWT is primary in production**)
- **Quality:** **Pytest `9.2.0`**, **pytest-asyncio `1.5.0`**, **Ruff `0.17.8`**, **Mypy `1.20.2`** (`71` tests passing, `60` files mypy-clean)

## Internal Layers (`apps/api/app/`)
- `api/v1/` — 9 routers exposing **111 `/api/v1` endpoints** (`me`, `families`, `care`, `assistant`, `vault`, `safety`, `documents`, `notifications`, `extended`)
- `core/` — `config.py`, `auth.py`, `db.py`, `errors.py`, `logging.py`, `rate_limit.py`
- `domain/` — `briefing.py`, `documents.py`, `fun.py`, `safety.py`, `storyworld.py`
- `integrations/` — `sarvam.py`, `orchestrator.py` (`SetuSupervisor`), `language.py`, `storage.py`, `jobs.py`, `email.py`
- `models/` — 36 SQLAlchemy 2.0 ORM table mirrors
- `repositories/` — `data_gateway.py`, `supabase_rest.py`, `base.py`
- `schemas/` — `contracts.py`
- `services/` — `audit.py`
- `worker.py` — Redis queue consumer (`story_processing`, `document_extraction`, `narration_generation`)

## Deployment Files
- `Dockerfile` (`python:3.13-slim`, `uv pip install --system .`, binds `0.0.0.0:${PORT:-8000}`)
- `railway.json` (`setu-api`, healthcheck `/health/live`)
- `railway.worker.json` (`setu-worker`, `python -m app.worker`, unexposed)

## Commands
```powershell
uv sync
uv run uvicorn app.main:app --reload --port 8000
uv run python -m app.worker
uv run pytest -q
uv run ruff check app tests
uv run mypy app tests
```

## Security Requirements
Every family-scoped endpoint enforces Supabase JWT verification (`ES256`/`RS256` JWKS) and forwards the caller's JWT to PostgREST and private Storage. Provider keys (`SARVAM_API_KEY`) stay strictly server-side. OTPs, PINs, tokens, full documents, and raw audio are never logged.

## Documentation Links
- [Root README](../../README.md) · [Backend Architecture](../../docs/architecture/BACKEND_ARCHITECTURE.md) · [AI Architecture](../../docs/architecture/AI_ARCHITECTURE.md) · [Background Processing](../../docs/architecture/BACKGROUND_PROCESSING.md) · [Sarvam AI](../../docs/integrations/SARVAM_AI.md) · [Environment Matrix](../../docs/development/ENVIRONMENT_CONFIGURATION.md)
