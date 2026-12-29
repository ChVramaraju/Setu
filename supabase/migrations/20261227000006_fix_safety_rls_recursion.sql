-- Setu additive migration 000006: fix 42P17 infinite RLS recursion between
-- public.safety_analyses and public.trusted_contact_shares.
-- Uses recursion-safe SECURITY DEFINER helpers pinned to `search_path = public, auth`.

BEGIN;

CREATE OR REPLACE FUNCTION public.is_safety_analysis_owner(p_analysis_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.safety_analyses sa
    WHERE sa.id = p_analysis_id
      AND sa.owner_user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_shared_safety_analysis_recipient(p_analysis_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.trusted_contact_shares tcs
    WHERE tcs.safety_analysis_id = p_analysis_id
      AND tcs.shared_with_user_id = auth.uid()
      AND tcs.revoked_at IS NULL
      AND public.is_family_member(tcs.family_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_family_member_user(p_family_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.family_memberships fm
    WHERE fm.family_id = p_family_id
      AND fm.user_id = p_user_id
      AND fm.status = 'active'
  );
$$;

REVOKE ALL ON FUNCTION public.is_safety_analysis_owner(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_shared_safety_analysis_recipient(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_active_family_member_user(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_safety_analysis_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_shared_safety_analysis_recipient(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_family_member_user(uuid, uuid) TO authenticated;

-- Break recursion on safety_analyses
DROP POLICY IF EXISTS safety_analyses_select_owner_or_shared ON public.safety_analyses;
CREATE POLICY safety_analyses_select_owner_or_shared ON public.safety_analyses
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR public.is_shared_safety_analysis_recipient(id)
  );

-- Break recursion on trusted_contact_shares while preserving strict IDOR defense
DROP POLICY IF EXISTS trusted_shares_manage_sharer ON public.trusted_contact_shares;
CREATE POLICY trusted_shares_manage_sharer ON public.trusted_contact_shares
  FOR ALL TO authenticated
  USING (
    shared_by_user_id = auth.uid()
    AND public.is_family_member(family_id)
  )
  WITH CHECK (
    shared_by_user_id = auth.uid()
    AND public.is_family_member(family_id)
    AND public.is_safety_analysis_owner(safety_analysis_id)
    AND public.is_active_family_member_user(family_id, shared_with_user_id)
  );

COMMIT;
