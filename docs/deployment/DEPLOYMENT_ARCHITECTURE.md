# Deployment Architecture

Setu deploys as **three isolated cloud platforms** connected over HTTPS, caller-JWT headers, and Railway private networking.

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#10243A', 'primaryTextColor': '#F3E7D4', 'primaryBorderColor': '#D6A45F', 'lineColor': '#D6A45F', 'secondaryColor': '#1C344B', 'tertiaryColor': '#081522', 'clusterBkg': '#081522', 'clusterBorder': '#D6A45F'}}}%%
flowchart LR
    User["End Users<br/>(Desktop & Mobile HTTPS)"] --> V["Vercel Hobby<br/>setu-flame.vercel.app<br/>Node 22.x · iad1"]
    V -->|"BFF /api/v1/* + Bearer JWT"| API["Railway: setu-api<br/>setu-api-production-2cac4a1a.up.railway.app<br/>Southeast Asia (Singapore)"]
    V -->|"OAuth / GoTrue REST"| SB["Supabase Cloud: setu-dev<br/>ap-south-1 (Mumbai)<br/>PostgreSQL 17 · Auth · Storage"]
    API -->|"JWKS + PostgREST + Storage<br/>(Caller JWT + RLS)"| SB
    API -->|"Private internal<br/>redis.railway.internal"| R[("Railway: setu-redis<br/>Redis 8.2.13 + Volume<br/>No Public Proxy")]
    R <-->|"BLPOP / SET"| W["Railway: setu-worker<br/>python -m app.worker<br/>Unexposed"]
    API -->|"Server-side key"| SV["Sarvam AI APIs"]
    W -->|"Server-side key"| SV
```

## Platform Allocation & Cost Profile

| Service | Platform / Account Scope | Plan | Observed RAM / Usage | Cost |
| --- | --- | --- | --- | --- |
| `setu` (Web + BFF) | Vercel (`chvramarajus-projects`) | Hobby | Build `54s`, well under quotas | `$0/mo` |
| `setu-api` | Railway (`Pujitha Chekuri's Projects` / `setu`) | Limited Trial | `~148 MB` / `1 GB` cap | Draws from `$5` / 30d credit |
| `setu-worker` | Railway (`setu`) | Limited Trial | `~70 MB` / `1 GB` cap | Included above |
| `setu-redis` | Railway (`setu`) | Limited Trial | `~6 MB` container (`21.45M` RSS) | Included above |
| `setu-dev` | Supabase (`ap-south-1`) | Free | 36 tables, 4 private buckets | `$0/mo` |

- **Combined Railway RAM:** `~224 MB` / `1,024 MB` Trial cap (~22% utilized).
- **Estimated Railway burn:** `~$0.07–$0.09/day` (`~$2.20–$2.60/mo` if upgraded later). Requires explicit owner approval before upgrading to a paid plan or adding a payment method.
- **Isolation note:** Setu uses a dedicated Railway workspace completely separate from any unrelated projects.

## Build & Start Configurations (Committed on `main`)
- **Vercel:** `apps/web/vercel.json` (`framework: "nextjs"`), Root Directory `apps/web`, *"Include files outside the root directory"* enabled (for `@setu/design-tokens` & `@setu/shared-types`), Node.js `22.x`.
- **Railway API:** `apps/api/Dockerfile` (`python:3.13-slim`, `uv pip install --system .`), `apps/api/railway.json` (`uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`, healthcheck `/health/live`, `ON_FAILURE` max 5 retries).
- **Railway Worker:** `apps/api/Dockerfile`, `apps/api/railway.worker.json` (`python -m app.worker`, no public domain, no HTTP healthcheck, `ON_FAILURE` max 10 retries).
- **`.dockerignore`:** Excludes `.env*`, `__pycache__`, caches, `.venv`, and `tests/`.
