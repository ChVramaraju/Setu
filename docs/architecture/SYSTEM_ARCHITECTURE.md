# System Architecture

Setu is structured as a modular monorepo with strict trust boundaries between the browser, the Next.js Backend-for-Frontend (BFF), the FastAPI application server, the asynchronous Redis worker, Supabase (`Auth` + `PostgreSQL 17` + `PostgREST` + `Storage`), and Sarvam AI.

## End-to-End Topology

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#10243A', 'primaryTextColor': '#F3E7D4', 'primaryBorderColor': '#D6A45F', 'lineColor': '#D6A45F', 'secondaryColor': '#1C344B', 'tertiaryColor': '#081522', 'clusterBkg': '#081522', 'clusterBorder': '#D6A45F'}}}%%
flowchart TB
    Browser["Browser Client<br/>HTTPS + HttpOnly Cookies"] --> Vercel

    subgraph Vercel["Vercel Hobby (iad1 · Node 22.x)"]
        Pages["Next.js 16 App Router<br/>29 page routes"]
        AuthRoutes["/api/auth/* + /auth/callback<br/>PKCE OAuth & Session Rotation"]
        Bff["/api/v1/[...path]/route.ts<br/>BFF Proxy + Refresh Coalescing"]
    end

    subgraph Railway["Railway — setu Project (Singapore)"]
        API["setu-api<br/>FastAPI 0.168.5 · Uvicorn<br/>0.0.0.0:${PORT:-8080}"]
        Redis[("setu-redis<br/>Redis 8.2.13<br/>Private internal only")]
        Worker["setu-worker<br/>python -m app.worker<br/>No public port"]
    end

    subgraph Supabase["Supabase Cloud — setu-dev (ap-south-1)"]
        SBAuth["Auth (ES256 JWKS)<br/>Google OAuth + Email"]
        PG[("PostgreSQL 17 + PostgREST<br/>36 tables · 71 active RLS policies")]
        Storage[("Private Storage<br/>4 buckets")]
    end

    Sarvam["Sarvam AI<br/>Saaras · Bulbul · Mayura<br/>Sarvam 105B · Vision"]

    Pages --> Bff
    Pages --> AuthRoutes
    AuthRoutes --> SBAuth
    Bff -->|"Authorization: Bearer JWT"| API
    API -->|"Cached JWKS verify"| SBAuth
    API -->|"Caller JWT + PostgREST"| PG
    API -->|"Caller JWT + Storage RLS"| Storage
    API -->|"RPUSH / GET / SET NX EX"| Redis
    Redis -->|"BLPOP"| Worker
    Worker -->|"Bulbul TTS"| Sarvam
    API -->|"Server-side API key"| Sarvam
```

## Layer Responsibilities

| Layer | Directory | Responsibility | Trust Boundary |
| --- | --- | --- | --- |
| **Web UI** | `apps/web/src/components` | Renders Midnight Embrace portals, voice overlay, isolated `/demo`, accessible controls | Untrusted client; zero secrets, zero authorization enforcement |
| **Auth Route Handlers** | `apps/web/src/app/api/auth/*`, `apps/web/src/app/auth/callback` | Initiates Google PKCE S256, handles `code` & `token_hash` callbacks, manages `HttpOnly; Secure; SameSite=Lax` cookies | Server-side Next.js runtime; uses only `SUPABASE_URL` + `SUPABASE_ANON_KEY` |
| **BFF Proxy** | `apps/web/src/app/api/v1/[...path]/route.ts` | Reads `HttpOnly` access token, coalesces refreshes, handles bounded clock-skew wait (`<=15s`), enforces same-origin check on mutations, forwards Bearer JWT to FastAPI | Server-side Next.js runtime; prevents exposing tokens to browser JS |
| **FastAPI API** | `apps/api/app` | Auth verification (`ES256`/`RS256` JWKS), rate limiting, validation, business logic, `SetuSupervisor`, `DataGateway`, Storage calls, job dispatch | Authoritative application boundary; holds `SARVAM_API_KEY` |
| **Redis & Worker** | `apps/api/app/worker.py`, `apps/api/app/integrations/jobs.py` | Durable queue (`setu:jobs:queue`), job results (`setu:jobs:results:*`), distributed locks, dead-letter queue (`setu:jobs:dead_letter`), ephemeral TTS audio (`300s` TTL) | Private internal Railway network (`redis.railway.internal`); **never receives user JWTs** |
| **Database & Storage** | `supabase/migrations/`, `supabase/tests/` | 36 PostgreSQL tables, RLS enforcement, recipient-scoped invitation RPC, 4 private Storage buckets | Authoritative data-isolation boundary |
| **AI Adapters** | `apps/api/app/integrations/sarvam.py`, `agents/sarvam/client.py` | Typed HTTPX clients with retries, backoff, pooling, female speaker resolution | Server-side only; untrusted user/document input isolated |

## Key Architectural Decisions

1. **Caller-JWT + PostgREST Primary Path (no `service_role` in production):**
   - `DataGateway` (`apps/api/app/repositories/data_gateway.py`) supports both direct `asyncpg`/SQLAlchemy (`DATABASE_URL`) and Supabase PostgREST (`SUPABASE_URL` + `SUPABASE_ANON_KEY`).
   - Production deliberately leaves `DATABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` **unset** so every query and Storage upload executes under the verified user's JWT and PostgreSQL/Storage RLS policies.
2. **One Unified Companion (`SetuSupervisor`):**
   - Users talk to a single Setu assistant. Six specialist handlers operate internally behind `POST /api/v1/assistant/chat` and `/chat/stream`.
3. **Zero JWTs in Redis:**
   - For `narration_generation`, `setu-worker` synthesizes WAV bytes via Bulbul and places them in a short-TTL (`300s`) Redis key (`setu:jobs:audio:{jobId}`). `setu-api` consumes and deletes those bytes, then uploads them to `setu-storyworld` under the **caller's JWT**.
4. **Honest Fallback Disclosure:**
   - StoryWorld clearly labels `motion-illustrated-fallback` (not generated video); unimplemented capabilities (`whatsapp_notifications`, `voice_calling`, `voice_cloning`) are reported in `lockedCapabilities`.
5. **Scaffolded Future Services:**
   - `apps/ml-worker`, `apps/voice-service`, `automation/`, `document-intelligence/`, and `ml/` contain architectural placeholders and READMEs only; all active runtime code runs in `apps/web` and `apps/api`.

## Related Documentation
- [Frontend Architecture](FRONTEND_ARCHITECTURE.md)
- [Backend Architecture](BACKEND_ARCHITECTURE.md)
- [Database Architecture](DATABASE_ARCHITECTURE.md)
- [AI Architecture](AI_ARCHITECTURE.md)
- [Background Processing](BACKGROUND_PROCESSING.md)
- [Production Deployment](../deployment/PRODUCTION_DEPLOYMENT.md)
