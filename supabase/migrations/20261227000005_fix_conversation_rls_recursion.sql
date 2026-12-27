-- Setu additive migration 000005: fix 42P17 infinite RLS recursion between
-- public.conversations, public.conversation_members, and public.messages.
-- Uses recursion-safe SECURITY DEFINER helpers pinned to `search_path = public, auth`.

BEGIN;

CREATE OR REPLACE FUNCTION public.is_conversation_owner(p_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversations c
    WHERE c.id = p_conversation_id
      AND c.owner_user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_conversation_member(p_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_members cm
    WHERE cm.conversation_id = p_conversation_id
      AND cm.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_conversation(p_conversation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversations c
    WHERE c.id = p_conversation_id
      AND (
        c.owner_user_id = auth.uid()
        OR (
          c.visibility = 'family'
          AND c.family_id IS NOT NULL
          AND public.is_family_member(c.family_id)
        )
        OR EXISTS (
          SELECT 1
          FROM public.conversation_members cm
          WHERE cm.conversation_id = c.id
            AND cm.user_id = auth.uid()
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_post_in_conversation(p_conversation_id uuid, p_family_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversations c
    WHERE c.id = p_conversation_id
      AND (
        c.owner_user_id = auth.uid()
        OR (
          c.visibility = 'family'
          AND c.family_id IS NOT NULL
          AND public.is_family_member(c.family_id)
          AND (p_family_id IS NULL OR p_family_id = c.family_id)
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_add_conversation_member(p_conversation_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversations c
    WHERE c.id = p_conversation_id
      AND c.owner_user_id = auth.uid()
      AND (
        p_user_id = auth.uid()
        OR (
          c.family_id IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM public.family_memberships fm
            WHERE fm.family_id = c.family_id
              AND fm.user_id = p_user_id
              AND fm.status = 'active'
          )
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.is_conversation_owner(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_conversation_member(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_access_conversation(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_post_in_conversation(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_add_conversation_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_conversation_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_conversation_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_conversation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_post_in_conversation(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_add_conversation_member(uuid, uuid) TO authenticated;

-- Break recursion on conversations
DROP POLICY IF EXISTS conversations_select_authorized ON public.conversations;
CREATE POLICY conversations_select_authorized ON public.conversations
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR (
      visibility = 'family'
      AND family_id IS NOT NULL
      AND public.is_family_member(family_id)
    )
    OR public.is_conversation_member(id)
  );

-- Break recursion on conversation_members
DROP POLICY IF EXISTS conversation_members_select_self_or_owner ON public.conversation_members;
CREATE POLICY conversation_members_select_self_or_owner ON public.conversation_members
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_conversation_owner(conversation_id)
  );

DROP POLICY IF EXISTS conversation_members_manage_owner ON public.conversation_members;
CREATE POLICY conversation_members_manage_owner ON public.conversation_members
  FOR ALL TO authenticated
  USING (public.is_conversation_owner(conversation_id))
  WITH CHECK (public.can_add_conversation_member(conversation_id, user_id));

-- Simplify messages policies via SECURITY DEFINER helpers
DROP POLICY IF EXISTS messages_select_authorized ON public.messages;
CREATE POLICY messages_select_authorized ON public.messages
  FOR SELECT TO authenticated
  USING (public.can_access_conversation(conversation_id));

DROP POLICY IF EXISTS messages_insert_authorized ON public.messages;
CREATE POLICY messages_insert_authorized ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_user_id = auth.uid()
    AND sender_role = 'user'
    AND public.can_post_in_conversation(conversation_id, family_id)
  );

-- Simplify translation_versions message checks via SECURITY DEFINER helper
DROP POLICY IF EXISTS translation_versions_select_authorized ON public.translation_versions;
CREATE POLICY translation_versions_select_authorized ON public.translation_versions
  FOR SELECT TO authenticated
  USING (
    (
      source_table = 'memories'
      AND EXISTS (
        SELECT 1 FROM public.memories m
        WHERE m.id = translation_versions.source_id
          AND (m.owner_user_id = auth.uid() OR (m.visibility = 'family' AND public.is_family_member(m.family_id)))
      )
    )
    OR (
      source_table = 'messages'
      AND EXISTS (
        SELECT 1 FROM public.messages msg
        WHERE msg.id = translation_versions.source_id
          AND public.can_access_conversation(msg.conversation_id)
      )
    )
    OR (
      source_table = 'stories'
      AND EXISTS (
        SELECT 1 FROM public.stories s
        WHERE s.id = translation_versions.source_id
          AND (s.owner_user_id = auth.uid() OR (s.visibility = 'family' AND public.is_family_member(s.family_id)))
      )
    )
    OR (
      source_table = 'documents'
      AND EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id = translation_versions.source_id
          AND (
            d.owner_user_id = auth.uid()
            OR (d.visibility = 'family' AND d.family_id IS NOT NULL AND public.is_adult_family_member(d.family_id))
          )
      )
    )
  );

COMMIT;
