-- Setu additive migration 000007: harden StoryWorld story_processing_jobs UPDATE access.
--
-- Root cause addressed:
--   Migrations 000002 (SELECT), 000003 (SELECT grant), and 000004 (INSERT policy + grant)
--   left `public.story_processing_jobs` with NO UPDATE privilege and NO UPDATE RLS policy
--   for `authenticated`. Because `apps/api/app/api/v1/vault.py` executes status updates
--   with the caller's JWT, `process_story_pipeline` and `retry_story_job_step` silently
--   updated 0 rows under RLS.
--
-- Least-privilege design:
--   1. Explicitly revoke UPDATE from PUBLIC and anon (keeps anon at zero access).
--   2. Grant column-level UPDATE ONLY on `(status, provider, error_code)` to `authenticated`.
--      Application queries never mutate `id`, `story_id`, `family_id`, `step_key`,
--      `idempotency_key`, `created_at`, or `updated_at` (`trg_story_jobs_updated_at` handles
--      `updated_at` server-side).
--   3. Add RLS policy `story_jobs_update_owner_or_admin` with matching USING and WITH CHECK
--      clauses aligned with `stories_update_owner_or_admin` and `story_scenes_manage_owner`,
--      while enforcing `visibility = 'family'` for non-owner family admins so private stories
--      remain strictly owner-only, and requiring active `is_family_member(family_id)`.
--   4. Add defense-in-depth BEFORE UPDATE trigger preventing mutation of identity columns
--      (`id`, `story_id`, `family_id`, `step_key`, `created_at`) even if future grants widen.
--
-- Does NOT modify migrations 000001..000006, disable RLS, or alter SELECT/INSERT policies.

BEGIN;

-- 1. Defense-in-depth immutability guard for story_processing_jobs identity columns
CREATE OR REPLACE FUNCTION public.enforce_story_job_immutability()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.story_id IS DISTINCT FROM OLD.story_id
     OR NEW.family_id IS DISTINCT FROM OLD.family_id
     OR NEW.step_key IS DISTINCT FROM OLD.step_key
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'STORY_JOB_IMMUTABLE_IDENTITY'
      USING ERRCODE = '42501',
            DETAIL = 'story_processing_jobs identity and family association columns cannot be reassigned.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_story_jobs_enforce_immutable ON public.story_processing_jobs;
CREATE TRIGGER trg_story_jobs_enforce_immutable
  BEFORE UPDATE ON public.story_processing_jobs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_story_job_immutability();

-- 2. Minimum required UPDATE grants (column-level only; zero access for PUBLIC/anon)
REVOKE UPDATE ON public.story_processing_jobs FROM PUBLIC, anon;
GRANT UPDATE (status, provider, error_code) ON public.story_processing_jobs TO authenticated;

-- 3. RLS UPDATE policy with symmetric USING and WITH CHECK aligned with Setu story auth model
DROP POLICY IF EXISTS story_jobs_update_owner_or_admin ON public.story_processing_jobs;
CREATE POLICY story_jobs_update_owner_or_admin ON public.story_processing_jobs
  FOR UPDATE TO authenticated
  USING (
    public.is_family_member(family_id)
    AND EXISTS (
      SELECT 1
      FROM public.stories s
      WHERE s.id = story_processing_jobs.story_id
        AND s.family_id = story_processing_jobs.family_id
        AND (
          s.owner_user_id = auth.uid()
          OR (s.visibility = 'family' AND public.is_family_admin(s.family_id))
        )
    )
  )
  WITH CHECK (
    public.is_family_member(family_id)
    AND EXISTS (
      SELECT 1
      FROM public.stories s
      WHERE s.id = story_processing_jobs.story_id
        AND s.family_id = story_processing_jobs.family_id
        AND (
          s.owner_user_id = auth.uid()
          OR (s.visibility = 'family' AND public.is_family_admin(s.family_id))
        )
    )
  );

COMMIT;
