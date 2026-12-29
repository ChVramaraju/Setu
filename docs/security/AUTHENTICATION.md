# Authentication

Setu uses **Supabase Auth** (`setu-dev`) with **asymmetric ES256 JWT signing**, **Google OAuth PKCE S256**, and **HttpOnly cookie sessions** managed exclusively by server-side Next.js route handlers.

## Session Cookies (`apps/web/src/lib/auth/config.ts`)

| Cookie Name | Purpose | Flags in Production | Max-Age |
| --- | --- | --- | --- |
| `setu_sb_access_token` | Short-lived Supabase ES256 access JWT | `HttpOnly; Secure; SameSite=Lax; Path=/` | `>=60s` (`expires_in`, typically `3600s`) |
| `setu_sb_refresh_token` | Supabase refresh token (never exposed to JS) | `HttpOnly; Secure; SameSite=Lax; Path=/` | `30 days` |
| `setu_pkce_verifier` | Temporary PKCE S256 verifier (cleared on callback) | `HttpOnly; Secure; SameSite=Lax; Path=/` | `600s` |
| `setu_oauth_state` | CSRF state token for OAuth callback | `HttpOnly; Secure; SameSite=Lax; Path=/` | `600s` |
| `setu_post_auth_next` | Sanitized relative post-login route (open-redirect safe) | `HttpOnly; Secure; SameSite=Lax; Path=/` | `600s` |

## Authentication Flows (`apps/web/src/app/api/auth/*` & `/auth/callback`)

- **Google OAuth (`GET /api/auth/google`):** Generates cryptographic PKCE verifier/challenge + state, redirects to `https://<project>.supabase.co/auth/v1/authorize?provider=google&code_challenge_method=s256&redirect_to=<WEB_APP_URL>/auth/callback`. Verified live returning `HTTP 307` with all cookies set properly.
- **Email/Password (`POST /api/auth/login`, `/signup`):** Calls GoTrue REST using only `SUPABASE_ANON_KEY`; validates inputs via Zod.
- **Callback (`GET /auth/callback`):**
  - Verifies `oauth_state` match (CSRF protection) and exchanges PKCE `code` + `code_verifier`.
  - Also supports cross-device email confirmation and password recovery via `token_hash` + allow-listed `type` (`signup`, `recovery`, `email`, `invite`, `magiclink`, `email_change`).
  - Sanitizes `next` redirects via `sanitizeNextPath()` (blocks `//`, `\`, absolute URLs, and `/api/*`).
- **Refresh (`POST /api/auth/refresh` + BFF auto-refresh):** Rotates tokens cleanly and coalesces concurrent refreshes (`REFRESH_COALESCE_TTL_MS = 5000`).
- **Logout (`POST /api/auth/logout`):** Clears both session cookies.

## FastAPI JWT Verification (`apps/api/app/core/auth.py`)

Every protected endpoint depends on `require_auth`:
- Verifies `Authorization: Bearer <token>` against `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` using `PyJWKClient` (`cache_keys=True`, `lifespan=300`, `timeout=5`).
- Enforces `algorithms=["ES256", "RS256"]`, `audience=settings.jwt_audience` (`authenticated`), `issuer=settings.expected_issuer`, `options={"require": ["exp", "sub"]}`, and UUID validation on `sub`.
- Uses bounded RFC 7519 `JWT_LEEWAY_SECONDS = 10` (measured ~`4.36s` drift on local dev clock).
- Verified live in production: missing token → `401 AUTH_REQUIRED`; forged/invalid JWT → `401 INVALID_TOKEN`.

## Production Supabase Auth Configuration
- **Site URL:** `https://setu-flame.vercel.app`
- **Redirect URLs (5):** `http://localhost:3000/**`, `http://localhost:3010/**`, `https://setu-flame.vercel.app/**`, `https://setu-flame.vercel.app/auth/callback`, `https://setu-flame.vercel.app/reset-password`
- **Google OAuth callback URI:** `https://zehysvtsqcsfaimjdiqk.supabase.co/auth/v1/callback` *(unchanged)*
- **Providers:** Google (`Enabled`), Email (`Enabled`, `Confirm email` on — note `RESEND_API_KEY` is unset for custom transactional email).
