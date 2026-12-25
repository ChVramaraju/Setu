# Setu Engineering Foundation
**Status:** Initial scaffold implementation. Local verification and generated lockfiles remain required.

## Runtime baseline
- Node.js 22 and pnpm 10 for TypeScript.
- Python 3.13 and uv for Python applications.
- Next.js 16 / React 19 for the web application.
- FastAPI for the API.
- PostgreSQL with pgvector and Redis for local infrastructure.
- Supabase CLI configuration under `supabase/config.toml`.

## Local setup
1. Install Node.js 22, pnpm 10, Python 3.13, uv and Docker Desktop.
2. Copy `.env.example` to `.env`; add only credentials needed for the services you run.
3. Run `pnpm install` from the repository root.
4. Run `uv sync --project apps/api`.
5. Start local infrastructure: `docker compose up -d`.
6. Start API: `uv run --project apps/api uvicorn app.main:app --reload --app-dir apps/api`.
7. Start web: `pnpm dev:web`.
8. Check `http://localhost:8000/health/live`.

## Supabase local development
Install the Supabase CLI, then run `supabase start`. Supabase local runs its own database stack; do not run it at the same time as the standalone PostgreSQL service on the same ports. Choose either standalone Postgres for direct database work or Supabase local for Auth/Storage/RLS development.

## Lockfiles
Generate `pnpm-lock.yaml` with `pnpm install` and `apps/api/uv.lock` with `uv lock --project apps/api` on a compatible local environment. Never hand-author lockfiles. CI currently installs without frozen lockfiles until generated lockfiles are committed; then switch CI to frozen installs.

## Security and scope
Never commit `.env`, provider credentials, service-role keys or real family data. Supabase service-role credentials are backend-only. Local Compose credentials are development-only.
The web page is a startup placeholder, not the finished product UI. API health endpoints check process availability only. Authentication, family workflows, Sarvam integrations and production data operations are not implemented by this scaffold.
