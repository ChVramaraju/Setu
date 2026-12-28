-- Setu additive migration 000008: revoke excess default DDL/TRUNCATE privileges
-- from `authenticated` across all 36 public tables.
--
-- Status: PROPOSED ONLY — NOT YET APPLIED TO LIVE `setu-dev`.
--
-- Evidence from live read-only audit of `setu-dev` (zehysvtsqcsfaimjdiqk, PG 17.12):
--   - All 36/36 `public` base tables currently grant REFERENCES, TRIGGER, and TRUNCATE
--     to `authenticated`.
--   - `anon` and `PUBLIC` hold zero privileges on all 36 `public` base tables.
--   - Root cause in `pg_default_acl` (`defaclobjtype = 'r'`, schema `public`):
--       owner_role = postgres:
--         {postgres=arwdDxtm/postgres, anon=Dxtm/postgres,
--          authenticated=Dxtm/postgres, service_role=Dxtm/postgres}
--     where D=TRUNCATE, x=REFERENCES, t=TRIGGER, m=MAINTAIN (PG 17).
--     Migration 000003 ran `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;` only,
--     leaving Dxtm granted to `authenticated` on all 36 tables.
--
-- Security rationale:
--   - TRUNCATE bypasses PostgreSQL Row-Level Security (RLS) completely and wipes rows.
--   - REFERENCES and TRIGGER are DDL privileges never required by end-user JWT calls.
--   - Foreign keys, triggers, and migrations execute as table owner (`postgres`),
--     never as `authenticated`.
--
-- Scope (strictly least-privilege, zero unrelated changes):
--   1. Revoke REFERENCES, TRIGGER, and TRUNCATE on ALL existing tables in schema `public`
--      from `authenticated` (covers all 36 Setu tables, including column-level REFERENCES).
--   2. Alter default table privileges for the migration owner role (`CURRENT_USER` / `postgres`)
--      in schema `public` so future tables do not re-grant REFERENCES, TRIGGER, or TRUNCATE
--      to `authenticated`.
--      Note: `supabase_admin` default ACLs are managed by Supabase and are NOT modified here;
--      tables created by `postgres` migrations are covered by this statement.
--   3. Preserves:
--      - ALL SELECT, INSERT, UPDATE, and DELETE grants for `authenticated`.
--      - Exact column-level UPDATE (status, provider, error_code) on `story_processing_jobs`
--        from migration 000007.
--      - ALL `service_role` and `anon` grants unchanged.
--      - Note on PG 17 `MAINTAIN` (`m`): intentionally NOT revoked here to match the approved
--        scope (`REFERENCES`, `TRIGGER`, `TRUNCATE`); recommend owner review for revoking
--        `MAINTAIN` in a follow-up or prior to apply.
--
-- Does NOT modify migrations 000001..000007, disable RLS, or alter existing policies/triggers.

BEGIN;

-- 1. Remove REFERENCES, TRIGGER, and TRUNCATE from `authenticated` on all existing public tables
REVOKE REFERENCES, TRIGGER, TRUNCATE ON ALL TABLES IN SCHEMA public FROM authenticated;

-- 2. Prevent future tables created in schema `public` by the migration role from re-granting them
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE REFERENCES, TRIGGER, TRUNCATE ON TABLES FROM authenticated;

COMMIT;
