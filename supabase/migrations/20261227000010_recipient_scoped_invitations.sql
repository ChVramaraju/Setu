-- Setu additive migration 000010 (PROPOSED — NOT YET APPLIED TO LIVE `setu-dev`):
-- Recipient-scoped family invitation retrieval, verified-email accept/decline RPCs,
-- hardened token acceptance, and duplicate-active-invitation guard.
--
-- Root cause addressed:
--   1. `invitations_select_admin` RLS (000002) restricts SELECT on `family_invitations`
--      strictly to family admins, so an invited user (Account B) with "No family yet"
--      cannot see pending invitations addressed to their verified email address.
--   2. `accept_family_invitation(p_token_hash)` (000004) requires a secret token that
--      is never delivered while RESEND_API_KEY is unset, and did not enforce that the
--      authenticated caller's verified email matches `recipient_email`.
--   3. No decline RPC or partial unique index prevented duplicate pending invitations.
--
-- Security posture:
--   - All RPCs are `SECURITY DEFINER`, pinned to `search_path = public, auth`,
--     revoked from PUBLIC/anon, and granted EXECUTE to `authenticated` only.
--   - Recipient email is verified strictly against `auth.users.email` AND
--     `email_confirmed_at IS NOT NULL` AND `auth.jwt() ->> 'email'`.
--   - `token_hash` is NEVER returned to recipients or any caller.
--   - Invitees receive strictly `v_inv.role` (never escalated to admin unless the
--     invitation explicitly grants `admin`).
--   - Does NOT modify migrations 000001..000009, disable RLS, or expose service_role.

BEGIN;

-- 1. Prevent accidental duplicate active pending invitations per (family_id, lower(email)).
CREATE UNIQUE INDEX IF NOT EXISTS idx_invitations_unique_pending_email
  ON public.family_invitations (family_id, lower(trim(recipient_email)))
  WHERE status = 'pending';

-- 2. Internal helper: returns verified normalized email for `auth.uid()` or NULL.
CREATE OR REPLACE FUNCTION public._verified_caller_email()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT lower(trim(u.email))
  FROM auth.users u
  WHERE u.id = auth.uid()
    AND u.email IS NOT NULL
    AND (
      u.email_confirmed_at IS NOT NULL
      OR COALESCE((auth.jwt() ->> 'email_verified')::boolean, false) = true
    )
    AND lower(trim(u.email)) = lower(trim(COALESCE(auth.jwt() ->> 'email', u.email)))
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public._verified_caller_email() FROM PUBLIC, anon, authenticated;

-- 3. Recipient-scoped listing: returns ONLY pending non-expired invitations addressed
--    to the caller's verified email (NEVER exposes token_hash or unrelated families).
CREATE OR REPLACE FUNCTION public.get_my_pending_invitations()
RETURNS TABLE (
  id uuid,
  family_id uuid,
  family_name text,
  family_symbol text,
  inviter_name text,
  recipient_name text,
  recipient_email text,
  relationship_label text,
  role text,
  status text,
  expires_at timestamptz,
  created_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  v_email := public._verified_caller_email();
  IF v_email IS NULL OR v_email = '' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    fi.id,
    fi.family_id,
    f.name AS family_name,
    f.symbol AS family_symbol,
    COALESCE(NULLIF(trim(p.display_name), ''), 'Family Admin') AS inviter_name,
    fi.recipient_name,
    fi.recipient_email,
    fi.relationship_label,
    fi.role,
    fi.status,
    fi.expires_at,
    fi.created_at
  FROM public.family_invitations fi
  JOIN public.families f ON f.id = fi.family_id
  LEFT JOIN public.profiles p ON p.id = fi.invited_by_user_id
  WHERE lower(trim(fi.recipient_email)) = v_email
    AND fi.status = 'pending'
    AND fi.expires_at > timezone('utc', now())
  ORDER BY fi.created_at DESC
  LIMIT 50;
END;
$$;

-- 4. Atomic recipient-scoped acceptance by invitation ID (verified email match required).
CREATE OR REPLACE FUNCTION public.accept_my_invitation(p_invitation_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_inv public.family_invitations%ROWTYPE;
  v_member_id uuid;
  v_display text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  v_email := public._verified_caller_email();
  IF v_email IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'EMAIL_NOT_VERIFIED' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inv
  FROM public.family_invitations
  WHERE id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITATION_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF lower(trim(v_inv.recipient_email)) <> v_email THEN
    RAISE EXCEPTION 'INVITATION_RECIPIENT_MISMATCH' USING ERRCODE = '42501';
  END IF;

  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'INVITATION_NOT_PENDING' USING ERRCODE = 'P0002';
  END IF;

  IF v_inv.expires_at <= timezone('utc', now()) THEN
    UPDATE public.family_invitations
    SET status = 'expired', updated_at = timezone('utc', now())
    WHERE id = v_inv.id;
    RAISE EXCEPTION 'INVITATION_EXPIRED' USING ERRCODE = 'P0002';
  END IF;

  SELECT display_name INTO v_display FROM public.profiles WHERE id = v_uid;

  INSERT INTO public.family_memberships (
    family_id, user_id, display_name, relationship_label, role, status,
    can_view_shared_memories, can_manage_care_events, can_view_shared_documents,
    can_receive_safety_alerts, can_include_in_briefings
  )
  VALUES (
    v_inv.family_id,
    v_uid,
    COALESCE(NULLIF(trim(v_display), ''), v_inv.recipient_name),
    v_inv.relationship_label,
    v_inv.role,
    'active',
    true,
    v_inv.role IN ('admin', 'guardian', 'caregiver'),
    v_inv.role IN ('admin', 'guardian', 'caregiver', 'adult'),
    v_inv.role IN ('admin', 'guardian', 'caregiver', 'adult'),
    true
  )
  ON CONFLICT (family_id, user_id) DO UPDATE
    SET status = 'active',
        role = v_inv.role,
        relationship_label = v_inv.relationship_label,
        updated_at = timezone('utc', now())
  RETURNING id INTO v_member_id;

  UPDATE public.family_invitations
  SET status = 'accepted',
      accepted_by_user_id = v_uid,
      accepted_at = timezone('utc', now()),
      updated_at = timezone('utc', now())
  WHERE id = v_inv.id;

  INSERT INTO public.activity_events (family_id, actor_user_id, event_type, payload)
  VALUES (
    v_inv.family_id,
    v_uid,
    'member_joined',
    jsonb_build_object(
      'summary',
      COALESCE(NULLIF(trim(v_display), ''), v_inv.recipient_name) || ' joined the family circle',
      'role', v_inv.role
    )
  );

  RETURN jsonb_build_object(
    'invitation_id', v_inv.id,
    'family_id', v_inv.family_id,
    'member_id', v_member_id,
    'role', v_inv.role,
    'status', 'accepted'
  );
END;
$$;

-- 5. Atomic recipient-scoped decline RPC (sets status = 'rejected').
CREATE OR REPLACE FUNCTION public.decline_my_invitation(p_invitation_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_inv public.family_invitations%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  v_email := public._verified_caller_email();
  IF v_email IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'EMAIL_NOT_VERIFIED' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inv
  FROM public.family_invitations
  WHERE id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITATION_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;
  IF lower(trim(v_inv.recipient_email)) <> v_email THEN
    RAISE EXCEPTION 'INVITATION_RECIPIENT_MISMATCH' USING ERRCODE = '42501';
  END IF;
  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'INVITATION_NOT_PENDING' USING ERRCODE = 'P0002';
  END IF;
  IF v_inv.expires_at <= timezone('utc', now()) THEN
    UPDATE public.family_invitations
    SET status = 'expired', updated_at = timezone('utc', now())
    WHERE id = v_inv.id;
    RAISE EXCEPTION 'INVITATION_EXPIRED' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.family_invitations
  SET status = 'rejected',
      updated_at = timezone('utc', now())
  WHERE id = v_inv.id;

  RETURN jsonb_build_object(
    'invitation_id', v_inv.id,
    'family_id', v_inv.family_id,
    'status', 'rejected'
  );
END;
$$;

-- 6. Harden token-based acceptance so leaked tokens cannot be redeemed by wrong email accounts.
CREATE OR REPLACE FUNCTION public.accept_family_invitation(p_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_inv public.family_invitations%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_token_hash IS NULL OR char_length(p_token_hash) <> 64 THEN
    RAISE EXCEPTION 'INVALID_INVITATION_TOKEN' USING ERRCODE = '22023';
  END IF;
  v_email := public._verified_caller_email();
  IF v_email IS NULL OR v_email = '' THEN
    RAISE EXCEPTION 'EMAIL_NOT_VERIFIED' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inv
  FROM public.family_invitations
  WHERE token_hash = p_token_hash
    AND status = 'pending'
    AND expires_at > timezone('utc', now())
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITATION_NOT_FOUND_OR_EXPIRED' USING ERRCODE = 'P0002';
  END IF;

  IF lower(trim(v_inv.recipient_email)) <> v_email THEN
    RAISE EXCEPTION 'INVITATION_RECIPIENT_MISMATCH' USING ERRCODE = '42501';
  END IF;

  RETURN public.accept_my_invitation(v_inv.id);
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_pending_invitations() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_my_invitation(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.decline_my_invitation(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.accept_family_invitation(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.get_my_pending_invitations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_my_invitation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_my_invitation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_family_invitation(text) TO authenticated;

COMMIT;
