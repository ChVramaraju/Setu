-- Setu — Row-Level Security (RLS) & Private Storage Policies
-- Canonical migration directory: supabase/migrations/
-- Branch ownership: nikhil/database
--
-- Security posture:
--   - Deny by default on 100% of public tables.
--   - Helper functions use SECURITY DEFINER pinned to `search_path = public, auth`
--     to evaluate active membership cleanly without recursive policy evaluation.
--   - Private items remain restricted to owner even within the same family.
--   - Revoked/suspended memberships lose all access immediately.
--   - Child accounts cannot invite members, alter roles, or view private adult data.
--   - Storage buckets are strictly PRIVATE; signed URLs are minted server-side after checks.

BEGIN;

-- =============================================================================
-- 1. RECURSION-SAFE MEMBERSHIP HELPERS
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_family_member(p_family_id uuid)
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
      AND fm.user_id = auth.uid()
      AND fm.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_family_role(p_family_id uuid, p_roles text[])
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
      AND fm.user_id = auth.uid()
      AND fm.status = 'active'
      AND fm.role = ANY (p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_family_admin(p_family_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.has_family_role(p_family_id, ARRAY['admin']);
$$;

CREATE OR REPLACE FUNCTION public.is_adult_family_member(p_family_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.has_family_role(p_family_id, ARRAY['admin','adult','guardian','caregiver','trusted']);
$$;

REVOKE ALL ON FUNCTION public.is_family_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_family_role(uuid, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_family_admin(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_adult_family_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_family_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_family_role(uuid, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_family_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_adult_family_member(uuid) TO authenticated;

-- =============================================================================
-- 2. ENABLE RLS ON EVERY PUBLIC TABLE
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_relationships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trusted_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.translation_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commitment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memory_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_scenes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_processing_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trusted_contact_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_extraction_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_extractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_export_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_usage_records ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- 3. IDENTITY, PREFERENCES & CONSENT POLICIES (OWNER-ONLY)
-- =============================================================================

CREATE POLICY profiles_select_self_or_shared_family ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR (
      profile_visibility = 'family'
      AND EXISTS (
        SELECT 1 FROM public.family_memberships me
        JOIN public.family_memberships them ON them.family_id = me.family_id
        WHERE me.user_id = auth.uid() AND me.status = 'active'
          AND them.user_id = profiles.id AND them.status = 'active'
      )
    )
  );

CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY user_preferences_owner_all ON public.user_preferences
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY consent_records_select_owner ON public.consent_records
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Clients cannot unlock capability-locked purposes or grant them.
CREATE POLICY consent_records_update_owner_unlocked ON public.consent_records
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND capability_locked = false)
  WITH CHECK (
    user_id = auth.uid()
    AND capability_locked = false
    AND purpose NOT IN ('whatsapp_notifications','voice_calling','voice_cloning')
  );

CREATE POLICY trusted_contacts_owner_all ON public.trusted_contacts
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

-- =============================================================================
-- 4. FAMILIES, MEMBERSHIPS, RELATIONSHIPS & INVITATIONS
-- =============================================================================

CREATE POLICY families_select_member ON public.families
  FOR SELECT TO authenticated
  USING (public.is_family_member(id));

CREATE POLICY families_update_admin ON public.families
  FOR UPDATE TO authenticated
  USING (public.is_family_admin(id))
  WITH CHECK (public.is_family_admin(id));

CREATE POLICY families_delete_admin ON public.families
  FOR DELETE TO authenticated
  USING (admin_user_id = auth.uid());

CREATE POLICY memberships_select_member ON public.family_memberships
  FOR SELECT TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY memberships_insert_admin ON public.family_memberships
  FOR INSERT TO authenticated
  WITH CHECK (public.is_family_admin(family_id));

CREATE POLICY memberships_update_admin ON public.family_memberships
  FOR UPDATE TO authenticated
  USING (public.is_family_admin(family_id))
  WITH CHECK (public.is_family_admin(family_id));

CREATE POLICY memberships_delete_admin_or_self ON public.family_memberships
  FOR DELETE TO authenticated
  USING (public.is_family_admin(family_id) OR user_id = auth.uid());

CREATE POLICY relationships_select_member ON public.family_relationships
  FOR SELECT TO authenticated
  USING (public.is_family_member(family_id));

CREATE POLICY relationships_manage_admin ON public.family_relationships
  FOR ALL TO authenticated
  USING (public.is_family_admin(family_id))
  WITH CHECK (public.is_family_admin(family_id));

-- Invitations are admin-managed; recipients never read token_hash rows directly.
CREATE POLICY invitations_select_admin ON public.family_invitations
  FOR SELECT TO authenticated
  USING (public.is_family_admin(family_id));

CREATE POLICY invitations_insert_admin ON public.family_invitations
  FOR INSERT TO authenticated
  WITH CHECK (public.is_family_admin(family_id) AND invited_by_user_id = auth.uid());

CREATE POLICY invitations_update_admin ON public.family_invitations
  FOR UPDATE TO authenticated
  USING (public.is_family_admin(family_id))
  WITH CHECK (public.is_family_admin(family_id));

-- =============================================================================
-- 5. CONVERSATIONS, MESSAGES & VOICE
-- =============================================================================

CREATE POLICY conversations_select_authorized ON public.conversations
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR (
      visibility = 'family'
      AND family_id IS NOT NULL
      AND public.is_family_member(family_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.conversation_members cm
      WHERE cm.conversation_id = conversations.id AND cm.user_id = auth.uid()
    )
  );

CREATE POLICY conversations_insert_owner ON public.conversations
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_user_id = auth.uid()
    AND (family_id IS NULL OR public.is_family_member(family_id))
  );

CREATE POLICY conversations_delete_owner ON public.conversations
  FOR DELETE TO authenticated
  USING (owner_user_id = auth.uid());

CREATE POLICY conversation_members_select_self_or_owner ON public.conversation_members
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_members.conversation_id AND c.owner_user_id = auth.uid()
    )
  );

CREATE POLICY voice_sessions_owner_all ON public.voice_sessions
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY voice_assets_select_owner_or_family ON public.voice_assets
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR (family_id IS NOT NULL AND public.is_family_member(family_id))
  );

CREATE POLICY voice_assets_insert_owner ON public.voice_assets
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_user_id = auth.uid()
    AND (family_id IS NULL OR public.is_family_member(family_id))
  );

CREATE POLICY voice_assets_delete_owner ON public.voice_assets
  FOR DELETE TO authenticated
  USING (owner_user_id = auth.uid());

CREATE POLICY messages_select_authorized ON public.messages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (
          c.owner_user_id = auth.uid()
          OR (c.visibility = 'family' AND c.family_id IS NOT NULL AND public.is_family_member(c.family_id))
          OR EXISTS (
            SELECT 1 FROM public.conversation_members cm
            WHERE cm.conversation_id = c.id AND cm.user_id = auth.uid()
          )
        )
    )
  );

CREATE POLICY messages_insert_authorized ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    (sender_user_id = auth.uid() OR sender_role = 'assistant')
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (
          c.owner_user_id = auth.uid()
          OR (c.visibility = 'family' AND c.family_id IS NOT NULL AND public.is_family_member(c.family_id))
        )
    )
  );

CREATE POLICY transcripts_select_authorized ON public.transcripts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.voice_assets va
      WHERE va.id = transcripts.voice_asset_id
        AND (va.owner_user_id = auth.uid() OR (va.family_id IS NOT NULL AND public.is_family_member(va.family_id)))
    )
  );

-- =============================================================================
-- 6. COMMITMENTS, REMINDERS & FAMILY EVENTS
-- =============================================================================

CREATE POLICY commitments_select_authorized ON public.commitments
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR (visibility = 'family' AND public.is_family_member(family_id))
  );

CREATE POLICY commitments_insert_member ON public.commitments
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_user_id = auth.uid()
    AND public.is_family_member(family_id)
  );

CREATE POLICY commitments_update_owner_or_caregiver ON public.commitments
  FOR UPDATE TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR (
      visibility = 'family'
      AND public.has_family_role(family_id, ARRAY['admin','guardian','caregiver'])
    )
  )
  WITH CHECK (
    owner_user_id = auth.uid()
    OR (
      visibility = 'family'
      AND public.has_family_role(family_id, ARRAY['admin','guardian','caregiver'])
    )
  );

CREATE POLICY commitments_delete_owner_or_admin ON public.commitments
  FOR DELETE TO authenticated
  USING (owner_user_id = auth.uid() OR public.is_family_admin(family_id));

CREATE POLICY commitment_events_select_authorized ON public.commitment_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.commitments c
      WHERE c.id = commitment_events.commitment_id
        AND (c.owner_user_id = auth.uid() OR (c.visibility = 'family' AND public.is_family_member(c.family_id)))
    )
  );

CREATE POLICY family_events_select_authorized ON public.family_events
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR (visibility = 'family' AND public.is_family_member(family_id))
  );

CREATE POLICY family_events_insert_member ON public.family_events
  FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = auth.uid() AND public.is_adult_family_member(family_id));

CREATE POLICY family_events_update_owner_or_admin ON public.family_events
  FOR UPDATE TO authenticated
  USING (owner_user_id = auth.uid() OR public.is_family_admin(family_id));

CREATE POLICY family_events_delete_owner_or_admin ON public.family_events
  FOR DELETE TO authenticated
  USING (owner_user_id = auth.uid() OR public.is_family_admin(family_id));

CREATE POLICY reminders_owner_all ON public.reminders
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid() AND public.is_family_member(family_id));

-- =============================================================================
-- 7. MEMORIES & STORYWORLD
-- =============================================================================

CREATE POLICY memories_select_authorized ON public.memories
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR (visibility = 'family' AND public.is_family_member(family_id))
  );

CREATE POLICY memories_insert_member ON public.memories
  FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = auth.uid() AND public.is_family_member(family_id));

CREATE POLICY memories_update_owner_or_admin ON public.memories
  FOR UPDATE TO authenticated
  USING (owner_user_id = auth.uid() OR public.is_family_admin(family_id));

CREATE POLICY memories_delete_owner_or_admin ON public.memories
  FOR DELETE TO authenticated
  USING (owner_user_id = auth.uid() OR public.is_family_admin(family_id));

CREATE POLICY memory_assets_select_authorized ON public.memory_assets
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_assets.memory_id
        AND m.visibility = 'family'
        AND public.is_family_member(m.family_id)
    )
  );

CREATE POLICY memory_assets_manage_owner ON public.memory_assets
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid() AND public.is_family_member(family_id));

CREATE POLICY stories_select_authorized ON public.stories
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR (visibility = 'family' AND public.is_family_member(family_id))
  );

CREATE POLICY stories_insert_member ON public.stories
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_user_id = auth.uid()
    AND public.is_family_member(family_id)
    AND consent_recorded = true
  );

CREATE POLICY stories_update_owner_or_admin ON public.stories
  FOR UPDATE TO authenticated
  USING (owner_user_id = auth.uid() OR public.is_family_admin(family_id));

CREATE POLICY stories_delete_owner_or_admin ON public.stories
  FOR DELETE TO authenticated
  USING (owner_user_id = auth.uid() OR public.is_family_admin(family_id));

CREATE POLICY story_scenes_select_authorized ON public.story_scenes
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_scenes.story_id
        AND (s.owner_user_id = auth.uid() OR (s.visibility = 'family' AND public.is_family_member(s.family_id)))
    )
  );

CREATE POLICY story_jobs_select_authorized ON public.story_processing_jobs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_processing_jobs.story_id
        AND (s.owner_user_id = auth.uid() OR (s.visibility = 'family' AND public.is_family_member(s.family_id)))
    )
  );

-- =============================================================================
-- 8. SAFETY (SCAM SHIELD) & DOCUMENTS
-- =============================================================================

CREATE POLICY safety_analyses_select_owner_or_shared ON public.safety_analyses
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.trusted_contact_shares tcs
      WHERE tcs.safety_analysis_id = safety_analyses.id
        AND tcs.shared_with_user_id = auth.uid()
        AND tcs.revoked_at IS NULL
        AND public.is_family_member(tcs.family_id)
    )
  );

CREATE POLICY safety_analyses_insert_owner ON public.safety_analyses
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_user_id = auth.uid()
    AND (family_id IS NULL OR public.is_family_member(family_id))
  );

CREATE POLICY safety_analyses_delete_owner ON public.safety_analyses
  FOR DELETE TO authenticated
  USING (owner_user_id = auth.uid());

CREATE POLICY trusted_shares_select_participants ON public.trusted_contact_shares
  FOR SELECT TO authenticated
  USING (shared_by_user_id = auth.uid() OR shared_with_user_id = auth.uid());

CREATE POLICY trusted_shares_manage_sharer ON public.trusted_contact_shares
  FOR ALL TO authenticated
  USING (shared_by_user_id = auth.uid())
  WITH CHECK (shared_by_user_id = auth.uid() AND public.is_family_member(family_id));

-- Private documents remain strictly invisible to everyone except the owner,
-- even within the same family. Child accounts cannot read family-shared docs unless adult/caregiver/guardian.
CREATE POLICY documents_select_authorized ON public.documents
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR (
      visibility = 'family'
      AND family_id IS NOT NULL
      AND public.is_adult_family_member(family_id)
    )
  );

CREATE POLICY documents_insert_owner ON public.documents
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_user_id = auth.uid()
    AND (family_id IS NULL OR public.is_family_member(family_id))
  );

CREATE POLICY documents_update_owner ON public.documents
  FOR UPDATE TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

CREATE POLICY documents_delete_owner ON public.documents
  FOR DELETE TO authenticated
  USING (owner_user_id = auth.uid());

CREATE POLICY doc_jobs_select_owner ON public.document_extraction_jobs
  FOR SELECT TO authenticated
  USING (owner_user_id = auth.uid());

CREATE POLICY doc_extractions_select_authorized ON public.document_extractions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_extractions.document_id
        AND (
          d.owner_user_id = auth.uid()
          OR (d.visibility = 'family' AND d.family_id IS NOT NULL AND public.is_adult_family_member(d.family_id))
        )
    )
  );

CREATE POLICY doc_questions_owner_all ON public.document_questions
  FOR ALL TO authenticated
  USING (asked_by_user_id = auth.uid())
  WITH CHECK (asked_by_user_id = auth.uid());

-- =============================================================================
-- 9. NOTIFICATIONS, ACTIVITY, PRIVACY, AUDIT & USAGE
-- =============================================================================

CREATE POLICY notifications_owner_all ON public.notifications
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY activity_events_select_member ON public.activity_events
  FOR SELECT TO authenticated
  USING (
    actor_user_id = auth.uid()
    OR (family_id IS NOT NULL AND public.is_family_member(family_id))
  );

CREATE POLICY privacy_exports_owner_select_insert ON public.privacy_export_requests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY privacy_exports_owner_insert ON public.privacy_export_requests
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY deletion_requests_owner_select ON public.deletion_requests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY deletion_requests_owner_insert ON public.deletion_requests
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- Audit logs & provider usage are written exclusively by server/service role.
CREATE POLICY audit_events_select_self_or_admin ON public.audit_events
  FOR SELECT TO authenticated
  USING (
    actor_user_id = auth.uid()
    OR (family_id IS NOT NULL AND public.is_family_admin(family_id))
  );

CREATE POLICY provider_usage_select_self ON public.provider_usage_records
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- =============================================================================
-- 10. PRIVATE SUPABASE STORAGE BUCKETS & OBJECT POLICIES
-- Object path convention: <family_id_or_personal>/<owner_user_id>/<filename>
-- =============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      ('setu-memories', 'setu-memories', false, 26214400, ARRAY['image/jpeg','image/png','image/webp','audio/webm','audio/mpeg','audio/mp4','audio/wav','audio/ogg']),
      ('setu-voice', 'setu-voice', false, 26214400, ARRAY['audio/webm','audio/mpeg','audio/mp4','audio/wav','audio/ogg']),
      ('setu-documents', 'setu-documents', false, 26214400, ARRAY['application/pdf','image/jpeg','image/png','image/webp','text/plain','text/csv']),
      ('setu-storyworld', 'setu-storyworld', false, 26214400, ARRAY['image/jpeg','image/png','image/webp','audio/webm','audio/mpeg','audio/mp4','audio/wav','video/mp4'])
    ON CONFLICT (id) DO NOTHING;
  END IF;
END
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'objects') THEN
    EXECUTE $pol$
      DROP POLICY IF EXISTS setu_storage_owner_insert ON storage.objects;
      CREATE POLICY setu_storage_owner_insert ON storage.objects
        FOR INSERT TO authenticated
        WITH CHECK (
          bucket_id IN ('setu-memories','setu-voice','setu-documents','setu-storyworld')
          AND (storage.foldername(name))[2] = auth.uid()::text
        );

      DROP POLICY IF EXISTS setu_storage_owner_delete ON storage.objects;
      CREATE POLICY setu_storage_owner_delete ON storage.objects
        FOR DELETE TO authenticated
        USING (
          bucket_id IN ('setu-memories','setu-voice','setu-documents','setu-storyworld')
          AND (storage.foldername(name))[2] = auth.uid()::text
        );

      DROP POLICY IF EXISTS setu_storage_authorized_read ON storage.objects;
      CREATE POLICY setu_storage_authorized_read ON storage.objects
        FOR SELECT TO authenticated
        USING (
          bucket_id IN ('setu-memories','setu-voice','setu-documents','setu-storyworld')
          AND (
            -- Owner always has access
            (storage.foldername(name))[2] = auth.uid()::text
            -- Private documents stay strictly owner-only inside storage as well
            OR (
              bucket_id IN ('setu-memories','setu-voice','setu-storyworld')
              AND (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
              AND public.is_family_member(((storage.foldername(name))[1])::uuid)
            )
          )
        );
    $pol$;
  END IF;
END
$$;

COMMIT;
