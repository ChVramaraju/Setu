-- Setu additive migration 000009 (PROPOSED ONLY — NOT YET APPLIED TO LIVE `setu-dev`):
-- Revoke PostgreSQL 17+ `MAINTAIN` (`m`) privilege from `authenticated` across all
-- `public` tables and future default table privileges for the migration owner role.
--
-- Security rationale (verified locally on PostgreSQL 18 simulating Supabase PG 17 `Dxtm` ACL):
--   - On SELECT-only tables (e.g. `public.activity_events`), `MAINTAIN` allows an
--     `authenticated` caller to execute `LOCK TABLE ... IN ACCESS EXCLUSIVE MODE`
--     (denial-of-service table lock) and `ANALYZE` / `VACUUM` / `REINDEX` / `CLUSTER`.
--   - End-user JWT requests NEVER require `MAINTAIN`.
--   - Kept separate from migration 000008 so `000008` remains unmodified and owners can
--     approve `000008` alone or `000008` + `000009` together.
--   - Does NOT touch `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `000007` column grants,
--     `service_role`, or `anon`.

BEGIN;

DO $$
BEGIN
  IF current_setting('server_version_num')::int >= 170000 THEN
    EXECUTE 'REVOKE MAINTAIN ON ALL TABLES IN SCHEMA public FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE MAINTAIN ON TABLES FROM authenticated';
  END IF;
END
$$;

COMMIT;
