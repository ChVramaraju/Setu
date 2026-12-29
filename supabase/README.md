# Setu Supabase (`setu-dev`)

Canonical home for Supabase configuration, **authoritative PostgreSQL migrations**, and **SQL RLS security test suites**.

- **Canonical migration directory:** `supabase/migrations/` (chosen authoritative system; `database/` holds schema docs only).
- **Project:** `setu-dev` (`ap-south-1`, PostgreSQL 17).
- **Live schema:** `36` public tables, RLS enabled on all `36`, `71` active policies, `4` private Storage buckets (`setu-memories`, `setu-voice`, `setu-documents`, `setu-storyworld`).

## Migrations Status (`supabase/migrations/`)
- `000001`–`000007`: **Applied & verified** (initial schema, RLS/storage helpers, grants, triggers, recursion fixes, `story_processing_jobs` column-level `UPDATE` policy).
- `000008` & `000009`: **Committed, NOT yet applied** on live `setu-dev` (least-privilege revocation of excess `REFERENCES`/`TRIGGER`/`TRUNCATE`/`MAINTAIN` grants; pending explicit owner approval).
- `000010`: **Applied & live-verified** (recipient-scoped family invitation lookup/accept/decline RPCs).

## Security Test Suites (`supabase/tests/`)
`rls_isolation_test.sql`, `story_jobs_rls_test.sql`, `invitations_rls_test.sql`, `excess_privileges_test.sql`, `maintain_privilege_test.sql`.

## Security Rules
- Never commit `service_role` keys or project secrets.
- Production deliberately leaves `SUPABASE_SERVICE_ROLE_KEY` unset — uploads, downloads, and deletes run under the caller's verified JWT and Storage RLS.
- Storage buckets remain private (`public = false`) with short-lived signed URLs (`60s–3600s`).

## Documentation Links
- [Root README](../README.md) · [Database Architecture](../docs/architecture/DATABASE_ARCHITECTURE.md) · [Authorization & RLS](../docs/security/AUTHORIZATION_AND_RLS.md) · [Privacy & Storage](../docs/security/PRIVACY_AND_STORAGE.md) · [Supabase Integration](../docs/integrations/SUPABASE.md)
