# Production Deployment Runbook

## Live Endpoints & Deployment IDs (`main` `0afc35d483d4ca1f4d2d12938f050c98ae705fdc`)

| Component | Identifier | URL / Address |
| --- | --- | --- |
| **Vercel Frontend** | `EMz9V6ATEjngRpCkQgCKJyUYRjRJ` | `https://setu-flame.vercel.app` |
| **Railway API** | `4a606a95-4cb9-4117-bef5-e92b8c16a05a` | `https://setu-api-production-2cac4a1a.up.railway.app` |
| **Railway Worker** | `2c27f8e6-9835-4bad-bce0-dc5e39dff5c5` | Unexposed (`python -m app.worker`) |
| **Railway Redis** | `setu-redis` (`redis:8.2.13`) | `redis.railway.internal` (private only, public TCP proxy disabled) |
| **Supabase Project** | `setu-dev` (`zehysvtsqcsfaimjdiqk`) | `https://zehysvtsqcsfaimjdiqk.supabase.co` (`ap-south-1`) |

## Request & Auth Propagation

1. Browser hits `https://setu-flame.vercel.app/api/v1/...` with `HttpOnly; Secure; SameSite=Lax` session cookies.
2. Vercel BFF refreshes expiring tokens cleanly, applies same-origin mutation checks, and forwards `Authorization: Bearer <JWT>` to `API_INTERNAL_URL` (`https://setu-api-production-2cac4a1a.up.railway.app`).
3. Railway `setu-api` verifies the ES256 signature against Supabase JWKS, applies CORS (`https://setu-flame.vercel.app` allowed w/ credentials; unknown origins rejected with `400`), and calls Supabase PostgREST/Storage **using the caller's JWT**.
4. Async jobs enqueue onto private `setu-redis`, are processed by `setu-worker`, and return results without ever putting JWTs in Redis.

## Environment Variables Configured (Names Only)
See full matrix in [Environment Configuration](../development/ENVIRONMENT_CONFIGURATION.md).
- **Vercel (`setu`):** `SUPABASE_URL`, `SUPABASE_ANON_KEY` (Secret), `API_INTERNAL_URL`, `NEXT_PUBLIC_API_BASE_URL`, `WEB_APP_URL` (Prod), `SARVAM_CHAT_MODEL`, `SARVAM_TTS_MODEL`, `NEXT_PUBLIC_ENABLE_LIVE_API`.
- **Railway (`setu-api`):** `APP_ENV`, `APP_NAME`, `LOG_LEVEL`, `JWT_AUDIENCE`, `CORS_ORIGINS`, `REDIS_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SARVAM_API_KEY`.
- **Railway (`setu-worker`):** `APP_ENV`, `APP_NAME`, `LOG_LEVEL`, `REDIS_URL`, `SARVAM_API_KEY`.
- **Intentionally unset:** `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`.

## Health Verification Commands

```powershell
# API liveness & readiness (expect 200 ok / 200 ready)
curl.exe -sS https://setu-api-production-2cac4a1a.up.railway.app/health/live
curl.exe -sS https://setu-api-production-2cac4a1a.up.railway.app/health/ready

# End-to-end Vercel BFF -> Railway capabilities (expect 200, auth/postgrest/sarvam/redisQueue all true)
curl.exe -sS https://setu-flame.vercel.app/api/v1/system/capabilities
```

Expected `/health/ready` JSON (`storageSigningConfigured: false` is expected when `SUPABASE_SERVICE_ROLE_KEY` is intentionally unset):

```json
{"status":"ready","service":"setu-api","databaseConfigured":false,"databaseConnected":false,"ormReady":false,"postgrestConfigured":true,"authConfigured":true,"sarvamConfigured":true,"storageSigningConfigured":false}
```

## Troubleshooting

| Issue | Check | Fix |
| --- | --- | --- |
| Railway `/health/ready` returns `503 degraded` | Staged env vars not yet applied | Click **Deploy / Apply changes** banner on Railway canvas |
| Vercel BFF returns `502 API_UNREACHABLE` | Deployment predates `API_INTERNAL_URL` | Trigger Production Redeploy on Vercel |
| `OAuth` redirects to `auth_not_configured` | `SUPABASE_URL` / `SUPABASE_ANON_KEY` missing on active Vercel build | Add both vars (`Production, Preview`) and redeploy |
| CORS blocked in browser | Origin mismatch in `CORS_ORIGINS` | Ensure exact `https://setu-flame.vercel.app` (no trailing slash) is in `CORS_ORIGINS` |
| Worker idle / narration stuck `pending` | `setu-worker` missing `REDIS_URL` or `SARVAM_API_KEY` | Verify both vars and confirm startup log `"Setu worker listening on setu:jobs:queue"` |
| Railway trial credit approaching `$0` | Trial expires at 30d or `$5.00` | Obtain owner approval before upgrading to Hobby (`$5/mo` min) |

## Post-Deployment Polish Backlog (Non-Blocking)
1. Add `favicon.ico` (currently `404` on `/app`; `icon.svg` is `200`).
2. Investigate occasional React `#418` hydration text mismatch on `/login` → `/app` redirect.
3. Prevent `sarvam-105b` from echoing `<untrusted_context>` on empty/title-only document Q&A.
4. Update stale translation placeholder copy on `/app/family` (`"live Mayura auto-translate awaits API key"`).
5. Decide whether to apply pending least-privilege migrations `000008` and `000009`.
6. Optionally configure `RESEND_API_KEY` / `EMAIL_FROM` for transactional email delivery.
