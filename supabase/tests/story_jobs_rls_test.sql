-- Setu StoryWorld story_processing_jobs RLS & Least-Privilege Authorization Test
-- Targets additive migration 20261227000007_story_jobs_update_policy.sql.
-- Pure SQL/PL/pgSQL — works in BOTH psql & Supabase SQL Editor.
-- Runs inside a rolled-back transaction so ZERO synthetic rows persist.
-- Expected final output: a single row with result = 'STORY_JOBS_RLS_TESTS_PASSED'.

BEGIN;

-- 1. Metadata, RLS, column-level grant, and trigger assertions
DO $$
DECLARE
  v_rls boolean;
  v_qual text;
  v_with_check text;
  v_roles name[];
  v_upd_cols text[];
  v_trig_count integer;
BEGIN
  SELECT relrowsecurity INTO v_rls
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'story_processing_jobs';
  IF COALESCE(v_rls, false) IS NOT true THEN
    RAISE EXCEPTION 'FAIL: RLS must be enabled on public.story_processing_jobs';
  END IF;

  SELECT qual, with_check, roles INTO v_qual, v_with_check, v_roles
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'story_processing_jobs'
    AND policyname = 'story_jobs_update_owner_or_admin'
    AND cmd = 'UPDATE';
  IF v_qual IS NULL OR v_with_check IS NULL THEN
    RAISE EXCEPTION 'FAIL: story_jobs_update_owner_or_admin must define both USING and WITH CHECK';
  END IF;
  IF NOT ('authenticated' = ANY(v_roles)) OR ('anon' = ANY(v_roles)) OR ('public' = ANY(v_roles)) THEN
    RAISE EXCEPTION 'FAIL: story_jobs_update_owner_or_admin must target authenticated only, got %', v_roles;
  END IF;

  -- anon must have zero privileges on story_processing_jobs
  IF has_table_privilege('anon', 'public.story_processing_jobs', 'SELECT')
     OR has_table_privilege('anon', 'public.story_processing_jobs', 'INSERT')
     OR has_table_privilege('anon', 'public.story_processing_jobs', 'UPDATE')
     OR has_table_privilege('anon', 'public.story_processing_jobs', 'DELETE') THEN
    RAISE EXCEPTION 'FAIL: anon must have ZERO privileges on public.story_processing_jobs';
  END IF;

  -- authenticated must have NO table-level UPDATE or DELETE privilege
  IF has_table_privilege('authenticated', 'public.story_processing_jobs', 'UPDATE') THEN
    RAISE EXCEPTION 'FAIL: authenticated must NOT hold table-level UPDATE on story_processing_jobs';
  END IF;
  IF has_table_privilege('authenticated', 'public.story_processing_jobs', 'DELETE') THEN
    RAISE EXCEPTION 'FAIL: authenticated must NOT hold DELETE on story_processing_jobs';
  END IF;

  -- authenticated must hold column-level UPDATE on ONLY (status, provider, error_code)
  SELECT array_agg(column_name ORDER BY column_name) INTO v_upd_cols
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'story_processing_jobs'
    AND has_column_privilege('authenticated', 'public.story_processing_jobs', column_name, 'UPDATE');
  IF v_upd_cols IS DISTINCT FROM ARRAY['error_code', 'provider', 'status']::text[] THEN
    RAISE EXCEPTION 'FAIL: Expected authenticated UPDATE columns [error_code, provider, status], got %', v_upd_cols;
  END IF;

  SELECT count(*) INTO v_trig_count
  FROM pg_trigger
  WHERE tgrelid = 'public.story_processing_jobs'::regclass
    AND NOT tgisinternal
    AND tgname IN ('trg_story_jobs_enforce_immutable', 'trg_story_jobs_updated_at');
  IF v_trig_count <> 2 THEN
    RAISE EXCEPTION 'FAIL: Expected both immutability and updated_at triggers, got %', v_trig_count;
  END IF;
END $$;

-- 2. Create synthetic auth users for authorization matrix
INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data)
VALUES
  ('a1111111-1111-4111-8111-111111111111', 'story.alice@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Alice Owner"}'),
  ('a2222222-2222-4222-8222-222222222222', 'story.eve@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Eve Admin"}'),
  ('a3333333-3333-4333-8333-333333333333', 'story.sam@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Sam Adult"}'),
  ('a4444444-4444-4444-8444-444444444444', 'story.chotu@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Chotu Child"}'),
  ('a5555555-5555-4555-8555-555555555555', 'story.ravi@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Ravi RevokedOwner"}'),
  ('b1111111-1111-4111-8111-111111111111', 'story.bob@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Bob FamilyB"}');

-- 3. Execute full positive/negative matrix using exact vault.py UPDATE queries
DO $$
DECLARE
  v_fam_a uuid;
  v_fam_b uuid;
  v_story_family uuid;
  v_story_private uuid;
  v_story_ravi uuid;
  v_story_b uuid;
  v_returned_id uuid;
  v_returned_step text;
  v_status text;
  v_provider text;
  v_error_code text;
  v_old_updated timestamptz;
  v_new_updated timestamptz;
  v_rows integer;
  v_denied boolean;
BEGIN
  -- Alice creates Family A and adds Eve (admin), Sam (adult), Chotu (child), Ravi (adult)
  PERFORM set_config('request.jwt.claims', '{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  v_fam_a := public.create_family_with_admin('Story RLS Family A', 'bridge', 'en-IN');
  INSERT INTO public.family_memberships (family_id, user_id, display_name, relationship_label, role, status)
  VALUES
    (v_fam_a, 'a2222222-2222-4222-8222-222222222222', 'Eve', 'Mother', 'admin', 'active'),
    (v_fam_a, 'a3333333-3333-4333-8333-333333333333', 'Sam', 'Brother', 'adult', 'active'),
    (v_fam_a, 'a4444444-4444-4444-8444-444444444444', 'Chotu', 'Child', 'child', 'active'),
    (v_fam_a, 'a5555555-5555-4555-8555-555555555555', 'Ravi', 'Uncle', 'adult', 'active');

  -- Alice creates one family-visible story and one private story with processing jobs
  INSERT INTO public.stories (family_id, owner_user_id, title, narrator_name, original_transcript, consent_recorded, visibility)
  VALUES (v_fam_a, 'a1111111-1111-4111-8111-111111111111', 'Family Story', 'Alice', 'Hello', true, 'family')
  RETURNING id INTO v_story_family;

  INSERT INTO public.stories (family_id, owner_user_id, title, narrator_name, original_transcript, consent_recorded, visibility)
  VALUES (v_fam_a, 'a1111111-1111-4111-8111-111111111111', 'Private Story', 'Alice', 'Secret', true, 'private')
  RETURNING id INTO v_story_private;

  INSERT INTO public.story_processing_jobs (story_id, family_id, step_key, status, provider, error_code)
  VALUES
    (v_story_family, v_fam_a, 'language_translation', 'pending', NULL, 'PREV_ERR'),
    (v_story_private, v_fam_a, 'language_translation', 'pending', NULL, 'PRIV_ERR');

  -- Ravi (while active) creates his own story + job; Alice will later revoke Ravi
  PERFORM set_config('request.jwt.claims', '{"sub":"a5555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
  INSERT INTO public.stories (family_id, owner_user_id, title, narrator_name, original_transcript, consent_recorded, visibility)
  VALUES (v_fam_a, 'a5555555-5555-4555-8555-555555555555', 'Ravi Story', 'Ravi', 'Old tale', true, 'family')
  RETURNING id INTO v_story_ravi;
  INSERT INTO public.story_processing_jobs (story_id, family_id, step_key, status)
  VALUES (v_story_ravi, v_fam_a, 'story_understanding', 'pending');

  -- Bob creates Family B with his own story (target for cross-family reassignment checks)
  PERFORM set_config('request.jwt.claims', '{"sub":"b1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
  v_fam_b := public.create_family_with_admin('Story RLS Family B', 'bridge', 'en-IN');
  INSERT INTO public.stories (family_id, owner_user_id, title, narrator_name, original_transcript, consent_recorded, visibility)
  VALUES (v_fam_b, 'b1111111-1111-4111-8111-111111111111', 'Family B Story', 'Bob', 'Other', true, 'family')
  RETURNING id INTO v_story_b;

  -- [1] Authorized owner (Alice) runs exact vault.py process_story_pipeline UPDATE query
  PERFORM set_config('request.jwt.claims', '{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
  SELECT updated_at INTO v_old_updated
  FROM public.story_processing_jobs
  WHERE story_id = v_story_family AND step_key = 'language_translation';

  UPDATE public.story_processing_jobs
  SET status = 'completed', provider = 'mayura:v1'
  WHERE story_id = v_story_family AND step_key = 'language_translation'
  RETURNING id, updated_at INTO v_returned_id, v_new_updated;
  IF v_returned_id IS NULL THEN
    RAISE EXCEPTION 'FAIL: Owner process_story_pipeline UPDATE affected 0 rows';
  END IF;
  IF v_new_updated < v_old_updated THEN
    RAISE EXCEPTION 'FAIL: updated_at trigger regressed';
  END IF;

  -- [2] Authorized owner (Alice) runs exact vault.py retry_story_job_step UPDATE query
  UPDATE public.story_processing_jobs
  SET status = 'pending', error_code = NULL
  WHERE story_id = v_story_family AND step_key = 'language_translation'
  RETURNING step_key, status, provider, error_code INTO v_returned_step, v_status, v_provider, v_error_code;
  IF v_returned_step <> 'language_translation' OR v_status <> 'pending' OR v_error_code IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: Owner retry_story_job_step UPDATE did not return expected state';
  END IF;

  -- [3] Authorized owner (Alice) CAN update her own PRIVATE story job
  UPDATE public.story_processing_jobs
  SET status = 'in_progress', provider = 'mayura:v1'
  WHERE story_id = v_story_private AND step_key = 'language_translation';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'FAIL: Owner could not update own private story job (rows=%)', v_rows;
  END IF;

  -- Alice revokes Ravi's membership
  UPDATE public.family_memberships
  SET status = 'revoked'
  WHERE family_id = v_fam_a AND user_id = 'a5555555-5555-4555-8555-555555555555';

  -- [4] Authorized family admin (Eve) CAN update family-visible story job
  PERFORM set_config('request.jwt.claims', '{"sub":"a2222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
  UPDATE public.story_processing_jobs
  SET status = 'completed', provider = 'sarvam-105b'
  WHERE story_id = v_story_family AND step_key = 'language_translation';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'FAIL: Family admin could not update family-visible story job (rows=%)', v_rows;
  END IF;

  -- [5] Family admin (Eve) CANNOT update Alice's PRIVATE story job
  UPDATE public.story_processing_jobs
  SET status = 'failed'
  WHERE story_id = v_story_private AND step_key = 'language_translation';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: Non-owner admin updated private story job (rows=%)', v_rows;
  END IF;

  -- [6] Non-admin active adult member (Sam) CANNOT update Alice's family story job
  PERFORM set_config('request.jwt.claims', '{"sub":"a3333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
  UPDATE public.story_processing_jobs
  SET status = 'failed'
  WHERE story_id = v_story_family AND step_key = 'language_translation';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: Non-admin adult member updated another member''s story job (rows=%)', v_rows;
  END IF;

  -- [7] Child active member (Chotu) CANNOT update Alice's family story job
  PERFORM set_config('request.jwt.claims', '{"sub":"a4444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
  UPDATE public.story_processing_jobs
  SET status = 'failed'
  WHERE story_id = v_story_family AND step_key = 'language_translation';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: Child member updated story job (rows=%)', v_rows;
  END IF;

  -- [8] Revoked former owner (Ravi) CANNOT update even his own old story job
  PERFORM set_config('request.jwt.claims', '{"sub":"a5555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
  UPDATE public.story_processing_jobs
  SET status = 'failed'
  WHERE story_id = v_story_ravi AND step_key = 'story_understanding';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: Revoked member updated story job (rows=%)', v_rows;
  END IF;

  -- [9] Unrelated authenticated user (Bob, Family B) CANNOT update Family A job
  PERFORM set_config('request.jwt.claims', '{"sub":"b1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
  UPDATE public.story_processing_jobs
  SET status = 'failed'
  WHERE story_id = v_story_family AND step_key = 'language_translation';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 0 THEN
    RAISE EXCEPTION 'FAIL: Unrelated user (Family B) updated Family A story job (rows=%)', v_rows;
  END IF;

  -- [10] Ownership / family / identity reassignment rejected for authenticated owner (column grants)
  PERFORM set_config('request.jwt.claims', '{"sub":"a1111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

  v_denied := false;
  BEGIN
    UPDATE public.story_processing_jobs SET family_id = v_fam_b WHERE story_id = v_story_family;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: authenticated reassigned family_id'; END IF;

  v_denied := false;
  BEGIN
    UPDATE public.story_processing_jobs SET story_id = v_story_b WHERE story_id = v_story_family;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: authenticated reassigned story_id'; END IF;

  v_denied := false;
  BEGIN
    UPDATE public.story_processing_jobs SET step_key = 'final_published' WHERE story_id = v_story_family;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: authenticated mutated step_key'; END IF;

  v_denied := false;
  BEGIN
    UPDATE public.story_processing_jobs SET idempotency_key = 'tampered-key' WHERE story_id = v_story_family;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: authenticated mutated idempotency_key'; END IF;

  v_denied := false;
  BEGIN
    UPDATE public.story_processing_jobs SET updated_at = '2020-01-01T00:00:00Z' WHERE story_id = v_story_family;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: authenticated manually forged updated_at'; END IF;

  v_denied := false;
  BEGIN
    DELETE FROM public.story_processing_jobs WHERE story_id = v_story_family;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: authenticated deleted story_processing_jobs row'; END IF;

  -- [11] Anonymous role CANNOT update or read story_processing_jobs
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  EXECUTE 'SET LOCAL ROLE anon';

  v_denied := false;
  BEGIN
    UPDATE public.story_processing_jobs SET status = 'failed';
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: anon updated story_processing_jobs'; END IF;

  v_denied := false;
  BEGIN
    PERFORM 1 FROM public.story_processing_jobs LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: anon selected from story_processing_jobs'; END IF;

  -- [12] Defense-in-depth immutability trigger blocks reassignment even for privileged roles
  EXECUTE 'RESET ROLE';

  v_denied := false;
  BEGIN
    UPDATE public.story_processing_jobs SET family_id = v_fam_b WHERE story_id = v_story_family;
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM NOT LIKE '%STORY_JOB_IMMUTABLE_IDENTITY%' THEN
      RAISE EXCEPTION 'FAIL: Unexpected error on trigger family_id guard: %', SQLERRM;
    END IF;
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: Immutability trigger allowed family_id change'; END IF;

  v_denied := false;
  BEGIN
    UPDATE public.story_processing_jobs SET story_id = v_story_b WHERE story_id = v_story_family;
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM NOT LIKE '%STORY_JOB_IMMUTABLE_IDENTITY%' THEN
      RAISE EXCEPTION 'FAIL: Unexpected error on trigger story_id guard: %', SQLERRM;
    END IF;
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: Immutability trigger allowed story_id change'; END IF;

  v_denied := false;
  BEGIN
    UPDATE public.story_processing_jobs SET step_key = 'final_published' WHERE story_id = v_story_family;
  EXCEPTION WHEN insufficient_privilege THEN
    IF SQLERRM NOT LIKE '%STORY_JOB_IMMUTABLE_IDENTITY%' THEN
      RAISE EXCEPTION 'FAIL: Unexpected error on trigger step_key guard: %', SQLERRM;
    END IF;
    v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: Immutability trigger allowed step_key change'; END IF;
END $$;

SELECT 'STORY_JOBS_RLS_TESTS_PASSED' AS result;

ROLLBACK;
