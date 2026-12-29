# Environment Configuration Matrix

All variable names below are verified directly against `apps/api/app/core/config.py`, `apps/web/src/`, and `.env.example`. **Never commit or print secret values.**

## Frontend (`apps/web` — Vercel `setu`)

| Variable Name | Scope | Sensitivity | Required in Prod? | Purpose |
| --- | --- | :---: | :---: | --- |
| `SUPABASE_URL` | Server (Vercel `Production, Preview`) | Config | **Yes** | Supabase Auth URL (`https://<ref>.supabase.co`) |
| `SUPABASE_ANON_KEY` | Server (`Production, Preview`) | **Secret** | **Yes** | Supabase publishable/anon key for GoTrue REST calls |
| `API_INTERNAL_URL` | Server (`Production, Preview`) | Config | **Yes** | FastAPI upstream base URL used by BFF proxy (`/api/v1/[...path]`) |
| `NEXT_PUBLIC_API_BASE_URL` | Public (`Production, Preview`) | Config | **Yes** | Public backend URL fallback & feature-flag check |
| `WEB_APP_URL` | Server (`Production`) | Config | **Yes** | Canonical origin for OAuth callback redirects (`https://setu-flame.vercel.app`) |
| `NEXT_PUBLIC_ENABLE_LIVE_API` | Public (`Production, Preview`) | Config | **Yes** | Enables live backend mode (`true`) |
| `SARVAM_CHAT_MODEL` | Server (`Production, Preview`) | Config | Optional | Legacy `/api/assistant/chat` model (`sarvam-105b-conversations`) |
| `SARVAM_TTS_MODEL` | Server (`Production, Preview`) | Config | Optional | Legacy `/api/assistant/tts` model (`bulbul:v4-flash`) |
| `SARVAM_API_KEY` | Server only | **Secret** | **No (absent on Vercel)** | All live AI calls route through FastAPI (`setu-api` / `setu-worker`) |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Config | No | Supported fallbacks in `lib/auth/config.ts`; server-only names preferred |

## Backend API (`apps/api` — Railway `setu-api`)

| Variable Name | Sensitivity | Required in Prod? | Production Value / Source |
| --- | :---: | :---: | --- |
| `APP_ENV` | Config | **Yes** | `production` |
| `APP_NAME` | Config | **Yes** | `setu-api` |
| `LOG_LEVEL` | Config | **Yes** | `INFO` |
| `JWT_AUDIENCE` | Config | **Yes** | `authenticated` |
| `CORS_ORIGINS` | Config | **Yes** | Comma-separated allowed origins (Vercel prod URL + dev origin) |
| `REDIS_URL` | **Secret ref** | **Yes** (for worker) | `${{setu-redis.REDIS_URL}}` (private Railway network) |
| `SUPABASE_URL` | Config | **Yes** | `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | **Secret** | **Yes** | Supabase publishable/anon key (PostgREST + caller-JWT Storage) |
| `SARVAM_API_KEY` | **Secret** | **Yes** | Server-side Sarvam AI subscription key |
| `SARVAM_BASE_URL` | Config | Optional | Default `https://api.sarvam.ai` |
| `JWT_ISSUER` | Config | Optional | Derived automatically from `SUPABASE_URL/auth/v1` |
| `DATABASE_URL` | **Secret** | **No (intentionally unset)** | Optional direct `asyncpg`/SQLAlchemy DSN; PostgREST is primary |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** | **No (intentionally unset)** | Optional admin Storage signer; caller-JWT RLS is primary |
| `RESEND_API_KEY` / `EMAIL_FROM` | **Secret** / Config | Optional | Unset — transactional email disabled until configured |
| `GEMINI_API_KEY` / `HF_API_TOKEN` / `N8N_WEBHOOK_URL` | **Secret** | Optional | Unset in current production deployment |

## Background Worker (`apps/api` — Railway `setu-worker`)

| Variable Name | Sensitivity | Required in Prod? | Purpose |
| --- | :---: | :---: | --- |
| `APP_ENV` | Config | **Yes** | `production` |
| `APP_NAME` | Config | **Yes** | `setu-worker` |
| `LOG_LEVEL` | Config | **Yes** | `INFO` |
| `REDIS_URL` | **Secret ref** | **Yes** | `${{setu-redis.REDIS_URL}}` |
| `SARVAM_API_KEY` | **Secret** | **Yes** (for Bulbul narration) | Same verified Setu Sarvam key as `setu-api` |
