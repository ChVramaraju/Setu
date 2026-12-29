# Migration Rollback & Recovery Notes

Canonical migration path: `supabase/migrations/` (single migration history; do not duplicate in `database/migrations/`).

## Migrations

1. `20261227000001_initial_schema.sql`
   - Adds core Setu tables, constraints, UTC timestamps, `updated_at` triggers, `handle_new_user()` bootstrap trigger, and `create_family_with_admin()` RPC.
2. `20261227000002_rls_and_storage_policies.sql`
   - Enables Row-Level Security (RLS) on all 36 `public` tables, installs recursion-safe `SECURITY DEFINER` membership helpers, creates 4 private Storage buckets (`setu-memories`, `setu-voice`, `setu-documents`, `setu-storyworld`), and attaches path-scoped storage policies.

## Development Reset / Rollback Order

Only on disposable **development** databases (never production without explicit approval & backup):

1. Drop triggers on `auth.users`: `DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;`
2. Drop storage policies `setu_storage_*` on `storage.objects` (if present).
3. Drop helper functions (`create_family_with_admin`, `is_family_member`, `has_family_role`, `is_family_admin`, `is_adult_family_member`, `handle_new_user`, `set_updated_at`).
4. Drop tables in reverse dependency order (`provider_usage_records` → `audit_events` → ... → `profiles`) or run `supabase db reset` locally.
