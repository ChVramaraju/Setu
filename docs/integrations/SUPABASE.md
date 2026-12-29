# Supabase Integration

Setu uses the existing **Supabase Cloud** project **`setu-dev`** (`ap-south-1`, Mumbai, PostgreSQL 17) for Authentication, PostgreSQL/PostgREST data access, Row Level Security, and Private Object Storage.

## Active Components

- **Auth (`ES256` JWKS):**
  - Issuer: `https://zehysvtsqcsfaimjdiqk.supabase.co/auth/v1`
  - JWKS: `https://zehysvtsqcsfaimjdiqk.supabase.co/auth/v1/.well-known/jwks.json`
  - Production `Site URL`: `https://setu-flame.vercel.app`
  - Allowed Redirect URLs (`5`): `http://localhost:3000/**`, `http://localhost:3010/**`, `https://setu-flame.vercel.app/**`, `https://setu-flame.vercel.app/auth/callback`, `https://setu-flame.vercel.app/reset-password`
  - Providers: Google OAuth (`Enabled`, callback `https://zehysvtsqcsfaimjdiqk.supabase.co/auth/v1/callback`), Email (`Enabled`, `Confirm email` on).
- **PostgREST (`apps/api/app/repositories/supabase_rest.py`):**
  - Primary production persistence transport using `SUPABASE_URL` + `SUPABASE_ANON_KEY` + caller's `Bearer` JWT.
  - Shared keep-alive `httpx.AsyncClient` closed cleanly during FastAPI lifespan shutdown.
  - Leaves `DATABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` **intentionally unset** in production.
- **Storage (`apps/api/app/integrations/storage.py`):**
  - 4 private buckets: `setu-memories`, `setu-voice`, `setu-documents`, `setu-storyworld`.
  - Caller-JWT upload, signed download (`60s–3600s`, default `300s`), and delete with partial-failure cleanup retry.

## Canonical Migrations & Policy Suites
- Authoritative migrations: `supabase/migrations/` (`000001`–`000007` and `000010` applied live; `000008` and `000009` committed, unapplied pending approval).
- Policy tests: `supabase/tests/` (`5` SQL suites).
- Never create duplicate migrations in `database/` — keep schema documentation in `database/` and runnable migrations in `supabase/migrations/`.
