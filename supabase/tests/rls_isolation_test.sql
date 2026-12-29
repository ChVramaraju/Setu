-- Setu RLS Isolation & Integrity Test Script (Pure SQL/PL/pgSQL — works in BOTH psql & Supabase SQL Editor)
-- Runs inside a rolled-back transaction so ZERO synthetic rows persist.
-- Expected final output: a single row with result = 'RLS_ISOLATION_TESTS_PASSED'.

BEGIN;

-- Create synthetic auth users (Family A: admin, child, revoked; Family B: admin)
INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'alice.setu.test@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Alice Admin"}', now()),
  ('22222222-2222-4222-8222-222222222222', 'chotu.setu.test@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Chotu Child"}', now()),
  ('33333333-3333-4333-8333-333333333333', 'ravi.setu.test@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Revoked Member"}', now()),
  ('44444444-4444-4444-8444-444444444444', 'bob.setu.test@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Bob OtherFamily"}', now());

-- 1. Verify handle_new_user created profiles, preferences, and 3 locked-off consents per user
DO $$
DECLARE
  v_locked_count integer;
  v_profile_count integer;
BEGIN
  SELECT count(*) INTO v_profile_count
  FROM public.profiles
  WHERE id IN (
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    '33333333-3333-4333-8333-333333333333',
    '44444444-4444-4444-8444-444444444444'
  );
  IF v_profile_count <> 4 THEN
    RAISE EXCEPTION 'FAIL: Expected 4 auto-created profiles, got %', v_profile_count;
  END IF;

  SELECT count(*) INTO v_locked_count
  FROM public.consent_records
  WHERE user_id = '11111111-1111-4111-8111-111111111111'
    AND capability_locked = true
    AND granted = false;
  IF v_locked_count <> 3 THEN
    RAISE EXCEPTION 'FAIL: Expected 3 locked-off consent records for Alice, got %', v_locked_count;
  END IF;
END $$;

-- 2. Execute all RLS assertions inside one PL/pgSQL transaction with SET LOCAL ROLE authenticated
DO $$
DECLARE
  v_fam_a uuid;
  v_count integer;
  v_check_failed boolean := false;
  v_story_check_failed boolean := false;
BEGIN
  -- Impersonate Alice (Family A admin)
  PERFORM set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  v_fam_a := public.create_family_with_admin('Family Alpha Test', 'bridge', 'en-IN');

  INSERT INTO public.family_memberships (family_id, user_id, display_name, relationship_label, role, status)
  VALUES
    (v_fam_a, '22222222-2222-4222-8222-222222222222', 'Chotu', 'Child', 'child', 'active'),
    (v_fam_a, '33333333-3333-4333-8333-333333333333', 'Ravi', 'Relative', 'adult', 'revoked');

  INSERT INTO public.memories (family_id, owner_user_id, title, category, creator_name, original_text, visibility)
  VALUES
    (v_fam_a, '11111111-1111-4111-8111-111111111111', 'Shared Family Memory', 'story', 'Alice', 'Public inside Family Alpha', 'family'),
    (v_fam_a, '11111111-1111-4111-8111-111111111111', 'Alice Private Note', 'story', 'Alice', 'Only Alice can read', 'private');

  INSERT INTO public.documents (family_id, owner_user_id, file_name, mime_type, size_bytes, category, visibility)
  VALUES
    (v_fam_a, '11111111-1111-4111-8111-111111111111', 'Private_Insurance.pdf', 'application/pdf', 1024, 'insurance', 'private'),
    (v_fam_a, '11111111-1111-4111-8111-111111111111', 'Shared_Utility.pdf', 'application/pdf', 1024, 'utility', 'family');

  -- Alice must see both of her own memories and both documents
  SELECT count(*) INTO v_count FROM public.memories WHERE family_id = v_fam_a;
  IF v_count <> 2 THEN RAISE EXCEPTION 'FAIL: Alice should see 2 memories, got %', v_count; END IF;

  -- Alice must NOT be able to unlock capability-locked voice_cloning
  UPDATE public.consent_records
    SET granted = true
    WHERE user_id = '11111111-1111-4111-8111-111111111111' AND purpose = 'voice_cloning';
  IF FOUND THEN RAISE EXCEPTION 'FAIL: Locked consent must NOT be updatable by user'; END IF;

  -- Alice CAN toggle unlocked voice_processing
  UPDATE public.consent_records
    SET granted = true
    WHERE user_id = '11111111-1111-4111-8111-111111111111' AND purpose = 'voice_processing';
  IF NOT FOUND THEN RAISE EXCEPTION 'FAIL: Alice should be able to update unlocked voice_processing'; END IF;

  -- StoryWorld must reject consent_recorded = false
  BEGIN
    INSERT INTO public.stories (family_id, owner_user_id, title, narrator_name, original_transcript, consent_recorded)
    VALUES (v_fam_a, '11111111-1111-4111-8111-111111111111', 'No Consent', 'Alice', 'Test', false);
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    v_story_check_failed := true;
  END;
  IF NOT v_story_check_failed THEN RAISE EXCEPTION 'FAIL: StoryWorld allowed consent_recorded = false'; END IF;

  -- Impersonate Bob (Family B — completely separate user)
  PERFORM set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
  SELECT count(*) INTO v_count FROM public.families WHERE id = v_fam_a;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: Family B saw Family A record (%)', v_count; END IF;
  SELECT count(*) INTO v_count FROM public.memories WHERE family_id = v_fam_a;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: Family B saw Family A memories (%)', v_count; END IF;
  SELECT count(*) INTO v_count FROM public.documents WHERE family_id = v_fam_a;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: Family B saw Family A documents (%)', v_count; END IF;

  -- Impersonate Revoked member of Family A
  PERFORM set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
  SELECT count(*) INTO v_count FROM public.memories WHERE family_id = v_fam_a;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: Revoked member saw memories (%)', v_count; END IF;
  SELECT count(*) INTO v_count FROM public.documents WHERE family_id = v_fam_a;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: Revoked member saw documents (%)', v_count; END IF;

  -- Impersonate Child member of Family A
  PERFORM set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
  SELECT count(*) INTO v_count FROM public.memories WHERE family_id = v_fam_a;
  IF v_count <> 1 THEN RAISE EXCEPTION 'FAIL: Child should see ONLY 1 family memory, got %', v_count; END IF;
  SELECT count(*) INTO v_count FROM public.documents WHERE family_id = v_fam_a;
  IF v_count <> 0 THEN RAISE EXCEPTION 'FAIL: Child must see 0 adult/private documents, got %', v_count; END IF;

  -- Child must NOT be able to create invitations
  BEGIN
    INSERT INTO public.family_invitations (
      family_id, invited_by_user_id, recipient_name, recipient_email,
      relationship_label, role, token_hash, expires_at
    ) VALUES (
      v_fam_a, '22222222-2222-4222-8222-222222222222', 'Evil', 'evil@example.invalid',
      'Relative', 'admin', repeat('a', 64), now() + interval '7 days'
    );
  EXCEPTION WHEN insufficient_privilege THEN
    v_check_failed := true;
  END;
  IF NOT v_check_failed THEN RAISE EXCEPTION 'FAIL: Child was allowed to create family invitation'; END IF;

  -- Regression checks for migration 000004 security hardening
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'try_parse_uuid') THEN
    IF public.try_parse_uuid('------------------------------------') IS NOT NULL THEN
      RAISE EXCEPTION 'FAIL: try_parse_uuid accepted 36 hyphens';
    END IF;
    IF public.try_parse_uuid('11111111-1111-4111-8111-111111111111') IS NULL THEN
      RAISE EXCEPTION 'FAIL: try_parse_uuid rejected valid UUID';
    END IF;

    -- Back to Alice: create a safety analysis and ensure Bob cannot share it to himself (IDOR)
    PERFORM set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
    INSERT INTO public.safety_analyses (
      id, owner_user_id, submitted_text_hash, risk_category, explanation, analysis_source
    ) VALUES (
      '55555555-5555-4555-8555-555555555555',
      '11111111-1111-4111-8111-111111111111',
      repeat('b', 64),
      'high_risk',
      'Synthetic RLS isolation test analysis.',
      'local-heuristic'
    );

    -- Create a family conversation and verify Alice cannot spoof sender_role='assistant'
    INSERT INTO public.conversations (id, family_id, owner_user_id, kind, title, visibility)
    VALUES (
      '66666666-6666-4666-8666-666666666666',
      v_fam_a,
      '11111111-1111-4111-8111-111111111111',
      'family_channel',
      'Family Alpha Channel',
      'family'
    );
    v_check_failed := false;
    BEGIN
      INSERT INTO public.messages (conversation_id, family_id, sender_user_id, sender_role, kind, original_content)
      VALUES (
        '66666666-6666-4666-8666-666666666666',
        v_fam_a,
        '11111111-1111-4111-8111-111111111111',
        'assistant',
        'text',
        'Fake AI message'
      );
    EXCEPTION WHEN insufficient_privilege OR check_violation THEN
      v_check_failed := true;
    END;
    IF NOT v_check_failed THEN RAISE EXCEPTION 'FAIL: User spoofed assistant message role'; END IF;

    -- Valid user message succeeds
    INSERT INTO public.messages (conversation_id, family_id, sender_user_id, sender_role, kind, original_content)
    VALUES (
      '66666666-6666-4666-8666-666666666666',
      v_fam_a,
      '11111111-1111-4111-8111-111111111111',
      'user',
      'text',
      'Legitimate family message'
    );

    -- Alice cannot reassign a family memory to a random non-member family_id
    v_check_failed := false;
    BEGIN
      UPDATE public.memories
      SET family_id = '99999999-9999-4999-8999-999999999999'
      WHERE family_id = v_fam_a AND title = 'Shared Family Memory';
    EXCEPTION WHEN insufficient_privilege OR foreign_key_violation THEN
      v_check_failed := true;
    END;
    IF NOT v_check_failed THEN RAISE EXCEPTION 'FAIL: Cross-family memory reassignment allowed'; END IF;

    -- Bob (non-owner, non-member) must NOT be able to share Alice's safety analysis to himself
    PERFORM set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
    v_check_failed := false;
    BEGIN
      INSERT INTO public.trusted_contact_shares (
        safety_analysis_id, family_id, shared_by_user_id, shared_with_user_id
      ) VALUES (
        '55555555-5555-4555-8555-555555555555', v_fam_a,
        '44444444-4444-4444-8444-444444444444', '44444444-4444-4444-8444-444444444444'
      );
    EXCEPTION WHEN insufficient_privilege OR check_violation THEN
      v_check_failed := true;
    END;
    IF NOT v_check_failed THEN RAISE EXCEPTION 'FAIL: IDOR share of victim safety analysis succeeded'; END IF;

    -- Atomic invitation acceptance RPC works for Bob with matching SHA-256 token_hash
    PERFORM set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
    INSERT INTO public.family_invitations (
      family_id, invited_by_user_id, recipient_name, recipient_email,
      relationship_label, role, token_hash, expires_at
    ) VALUES (
      v_fam_a, '11111111-1111-4111-8111-111111111111', 'Bob Guest', 'bob.setu.test@example.invalid',
      'Uncle', 'adult', repeat('c', 64), now() + interval '7 days'
    );
    PERFORM set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","email":"bob.setu.test@example.invalid","email_verified":true,"role":"authenticated"}', true);
    PERFORM public.accept_family_invitation(repeat('c', 64));
    SELECT count(*) INTO v_count FROM public.families WHERE id = v_fam_a;
    IF v_count <> 1 THEN RAISE EXCEPTION 'FAIL: accept_family_invitation did not add Bob to Family A'; END IF;
  END IF;

  -- Regression checks for migration 000007 story_processing_jobs UPDATE hardening
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'story_processing_jobs'
      AND policyname = 'story_jobs_update_owner_or_admin'
  ) THEN
    DECLARE
      v_sj_story uuid;
      v_sj_rows integer;
    BEGIN
      PERFORM set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
      INSERT INTO public.stories (family_id, owner_user_id, title, narrator_name, original_transcript, consent_recorded, visibility)
      VALUES (v_fam_a, '11111111-1111-4111-8111-111111111111', 'RLS Job Story', 'Alice', 'Synthetic test', true, 'family')
      RETURNING id INTO v_sj_story;

      INSERT INTO public.story_processing_jobs (story_id, family_id, step_key, status)
      VALUES (v_sj_story, v_fam_a, 'language_translation', 'pending');

      UPDATE public.story_processing_jobs
      SET status = 'completed', provider = 'mayura:v1'
      WHERE story_id = v_sj_story AND step_key = 'language_translation';
      GET DIAGNOSTICS v_sj_rows = ROW_COUNT;
      IF v_sj_rows <> 1 THEN RAISE EXCEPTION 'FAIL: Owner could not update story_processing_jobs (%)', v_sj_rows; END IF;

      -- Bob (now adult non-admin in Family A) cannot update Alice's story job
      PERFORM set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
      UPDATE public.story_processing_jobs
      SET status = 'failed'
      WHERE story_id = v_sj_story AND step_key = 'language_translation';
      GET DIAGNOSTICS v_sj_rows = ROW_COUNT;
      IF v_sj_rows <> 0 THEN RAISE EXCEPTION 'FAIL: Non-admin member updated story_processing_jobs (%)', v_sj_rows; END IF;

      -- Alice cannot reassign story_processing_jobs.family_id
      PERFORM set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
      v_check_failed := false;
      BEGIN
        UPDATE public.story_processing_jobs
        SET family_id = '99999999-9999-4999-8999-999999999999'
        WHERE story_id = v_sj_story;
      EXCEPTION WHEN insufficient_privilege THEN
        v_check_failed := true;
      END;
      IF NOT v_check_failed THEN RAISE EXCEPTION 'FAIL: Reassignment of story_processing_jobs.family_id allowed'; END IF;
    END;
  END IF;

  EXECUTE 'RESET ROLE';
END $$;

-- Verify 4 private storage buckets exist
DO $$
DECLARE
  v_buckets integer;
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    SELECT count(*) INTO v_buckets
    FROM storage.buckets
    WHERE id IN ('setu-memories','setu-voice','setu-documents','setu-storyworld')
      AND public = false;
    IF v_buckets <> 4 THEN
      RAISE EXCEPTION 'FAIL: Expected 4 private Setu storage buckets, got %', v_buckets;
    END IF;
  END IF;
END $$;

SELECT 'RLS_ISOLATION_TESTS_PASSED' AS result;

ROLLBACK;
