-- Setu Recipient-Scoped Invitation Authorization & Lifecycle Test (migration 000010).
-- Pure SQL/PL/pgSQL — runs inside a rolled-back transaction (zero rows persisted).
-- Expected final output: a single row with result = 'INVITATIONS_RLS_TESTS_PASSED'.

BEGIN;

INSERT INTO auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at)
VALUES
  ('c1111111-1111-4111-8111-111111111111', 'inv.admin@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Admin A"}', now()),
  ('c2222222-2222-4222-8222-222222222222', 'inv.pujitha@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Pujitha B"}', now()),
  ('c3333333-3333-4333-8333-333333333333', 'inv.stranger@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Stranger C"}', now()),
  ('c4444444-4444-4444-8444-444444444444', 'inv.decline@example.invalid', 'authenticated', 'authenticated', '{"full_name":"Decline D"}', now());

DO $$
DECLARE
  v_fam uuid;
  v_inv_ok uuid;
  v_inv_dec uuid;
  v_inv_exp uuid;
  v_inv_rev uuid;
  v_cnt integer;
  v_res jsonb;
  v_denied boolean;
  v_role text;
BEGIN
  -- Admin A creates family and 4 invitations (1 valid, 1 to decline, 1 expired, 1 revoked)
  PERFORM set_config('request.jwt.claims', '{"sub":"c1111111-1111-4111-8111-111111111111","email":"inv.admin@example.invalid","email_verified":true,"role":"authenticated"}', true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  v_fam := public.create_family_with_admin('Invite Test Family', 'bridge', 'en-IN');

  INSERT INTO public.family_invitations (family_id, invited_by_user_id, recipient_name, recipient_email, relationship_label, role, token_hash, status, expires_at)
  VALUES (v_fam, 'c1111111-1111-4111-8111-111111111111', 'Pujitha', 'INV.Pujitha@example.invalid', 'Sister', 'adult', repeat('a', 64), 'pending', now() + interval '7 days')
  RETURNING id INTO v_inv_ok;

  -- Duplicate active pending invite for same (family_id, lower(email)) must fail
  v_denied := false;
  BEGIN
    INSERT INTO public.family_invitations (family_id, invited_by_user_id, recipient_name, recipient_email, relationship_label, role, token_hash, status, expires_at)
    VALUES (v_fam, 'c1111111-1111-4111-8111-111111111111', 'Pujitha Dup', 'inv.pujitha@example.invalid', 'Sister', 'adult', repeat('b', 64), 'pending', now() + interval '7 days');
  EXCEPTION WHEN unique_violation THEN
    v_denied := true;
  END;
  IF NOT v_denied THEN
    RAISE EXCEPTION 'FAIL: Duplicate pending invitation was allowed!';
  END IF;

  INSERT INTO public.family_invitations (family_id, invited_by_user_id, recipient_name, recipient_email, relationship_label, role, token_hash, status, expires_at)
  VALUES (v_fam, 'c1111111-1111-4111-8111-111111111111', 'Decline User', 'inv.decline@example.invalid', 'Relative', 'adult', repeat('c', 64), 'pending', now() + interval '7 days')
  RETURNING id INTO v_inv_dec;

  INSERT INTO public.family_invitations (family_id, invited_by_user_id, recipient_name, recipient_email, relationship_label, role, token_hash, status, expires_at)
  VALUES (v_fam, 'c1111111-1111-4111-8111-111111111111', 'Expired', 'inv.stranger@example.invalid', 'Relative', 'adult', repeat('d', 64), 'pending', now() - interval '1 hour')
  RETURNING id INTO v_inv_exp;

  INSERT INTO public.family_invitations (family_id, invited_by_user_id, recipient_name, recipient_email, relationship_label, role, token_hash, status, expires_at)
  VALUES (v_fam, 'c1111111-1111-4111-8111-111111111111', 'Revoked', 'inv.stranger@example.invalid', 'Relative', 'adult', repeat('e', 64), 'revoked', now() + interval '7 days')
  RETURNING id INTO v_inv_rev;

  -- [1] Stranger C sees 0 invitations (expired & revoked hidden; Pujitha's invite hidden!)
  PERFORM set_config('request.jwt.claims', '{"sub":"c3333333-3333-4333-8333-333333333333","email":"inv.stranger@example.invalid","email_verified":true,"role":"authenticated"}', true);
  SELECT count(*) INTO v_cnt FROM public.get_my_pending_invitations();
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'FAIL: Stranger saw % invitations', v_cnt; END IF;

  -- Stranger C CANNOT accept Pujitha's invite by ID OR by leaked token!
  v_denied := false;
  BEGIN
    PERFORM public.accept_my_invitation(v_inv_ok);
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: Stranger accepted Pujitha invitation by ID!'; END IF;

  v_denied := false;
  BEGIN
    PERFORM public.accept_family_invitation(repeat('a', 64));
  EXCEPTION WHEN insufficient_privilege THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: Stranger accepted Pujitha invitation by token!'; END IF;

  -- Expired & revoked cannot be accepted even by matching email
  v_denied := false;
  BEGIN
    PERFORM public.accept_my_invitation(v_inv_exp);
  EXCEPTION WHEN no_data_found THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: Expired invitation was accepted!'; END IF;

  v_denied := false;
  BEGIN
    PERFORM public.accept_my_invitation(v_inv_rev);
  EXCEPTION WHEN no_data_found THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: Revoked invitation was accepted!'; END IF;

  -- [2] Pujitha B sees ONLY her own pending invitation (case-insensitive email match!)
  PERFORM set_config('request.jwt.claims', '{"sub":"c2222222-2222-4222-8222-222222222222","email":"inv.pujitha@example.invalid","email_verified":true,"role":"authenticated"}', true);
  SELECT count(*) INTO v_cnt FROM public.get_my_pending_invitations();
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FAIL: Pujitha expected 1 invite, got %', v_cnt; END IF;

  -- Accept succeeds and assigns ONLY invited role (`adult`, NOT `admin`)
  v_res := public.accept_my_invitation(v_inv_ok);
  IF v_res->>'status' <> 'accepted' OR v_res->>'role' <> 'adult' THEN
    RAISE EXCEPTION 'FAIL: Unexpected accept result: %', v_res;
  END IF;

  SELECT role INTO v_role FROM public.family_memberships WHERE family_id = v_fam AND user_id = 'c2222222-2222-4222-8222-222222222222';
  IF v_role <> 'adult' THEN RAISE EXCEPTION 'FAIL: Role escalated or wrong (%)', v_role; END IF;

  -- Double acceptance rejected
  v_denied := false;
  BEGIN
    PERFORM public.accept_my_invitation(v_inv_ok);
  EXCEPTION WHEN no_data_found THEN v_denied := true;
  END;
  IF NOT v_denied THEN RAISE EXCEPTION 'FAIL: Double acceptance was allowed!'; END IF;

  -- [3] Decline User D declines cleanly
  PERFORM set_config('request.jwt.claims', '{"sub":"c4444444-4444-4444-8444-444444444444","email":"inv.decline@example.invalid","email_verified":true,"role":"authenticated"}', true);
  v_res := public.decline_my_invitation(v_inv_dec);
  IF v_res->>'status' <> 'rejected' THEN RAISE EXCEPTION 'FAIL: Decline failed: %', v_res; END IF;

  -- [4] Admin A sees updated statuses (`accepted` and `rejected`)
  PERFORM set_config('request.jwt.claims', '{"sub":"c1111111-1111-4111-8111-111111111111","email":"inv.admin@example.invalid","email_verified":true,"role":"authenticated"}', true);
  SELECT count(*) INTO v_cnt FROM public.family_invitations WHERE family_id = v_fam AND status = 'accepted';
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FAIL: Admin expected 1 accepted, got %', v_cnt; END IF;
  SELECT count(*) INTO v_cnt FROM public.family_invitations WHERE family_id = v_fam AND status = 'rejected';
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'FAIL: Admin expected 1 rejected, got %', v_cnt; END IF;

  EXECUTE 'RESET ROLE';
END $$;

SELECT 'INVITATIONS_RLS_TESTS_PASSED' AS result;

ROLLBACK;
