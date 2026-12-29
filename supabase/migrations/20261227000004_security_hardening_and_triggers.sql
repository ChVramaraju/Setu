-- Setu additive migration 000004: security hardening, RLS fixes, missing updated_at triggers,
-- and atomic invitation acceptance RPC.
-- Verified column-by-column against 20261227000001_initial_schema.sql.
-- Does NOT destroy or overwrite existing rows; does NOT edit migrations 000001..000003.

BEGIN;

-- 1. Missing updated_at triggers (from initial schema audit)
DROP TRIGGER IF EXISTS trg_doc_extraction_jobs_updated_at ON public.document_extraction_jobs;
CREATE TRIGGER trg_doc_extraction_jobs_updated_at
  BEFORE UPDATE ON public.document_extraction_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_doc_extractions_updated_at ON public.document_extractions;
CREATE TRIGGER trg_doc_extractions_updated_at
  BEFORE UPDATE ON public.document_extractions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_privacy_export_requests_updated_at ON public.privacy_export_requests;
CREATE TRIGGER trg_privacy_export_requests_updated_at
  BEFORE UPDATE ON public.privacy_export_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_deletion_requests_updated_at ON public.deletion_requests;
CREATE TRIGGER trg_deletion_requests_updated_at
  BEFORE UPDATE ON public.deletion_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Strict UUID validator helper (prevents 22P02 cast crashes from hyphenated 36-char strings)
CREATE OR REPLACE FUNCTION public.try_parse_uuid(p_value text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
BEGIN
  IF p_value IS NULL OR p_value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN NULL;
  END IF;
  RETURN p_value::uuid;
END;
$$;

-- 3. CRITICAL IDOR fix: trusted_contact_shares must prove caller owns safety_analysis_id
--    AND recipient is an active member of family_id.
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
    AND EXISTS (
      SELECT 1
      FROM public.safety_analyses sa
      WHERE sa.id = safety_analysis_id
        AND sa.owner_user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1
      FROM public.family_memberships fm
      WHERE fm.family_id = trusted_contact_shares.family_id
        AND fm.user_id = shared_with_user_id
        AND fm.status = 'active'
    )
  );

-- 4. HIGH: prevent assistant/system role spoofing and foreign sender_user_id in messages
DROP POLICY IF EXISTS messages_insert_authorized ON public.messages;
CREATE POLICY messages_insert_authorized ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_user_id = auth.uid()
    AND sender_role = 'user'
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND (
          c.owner_user_id = auth.uid()
          OR (
            c.visibility = 'family'
            AND c.family_id IS NOT NULL
            AND public.is_family_member(c.family_id)
            AND (messages.family_id IS NULL OR messages.family_id = c.family_id)
          )
        )
    )
  );

-- 5. HIGH: prevent cross-family reassignment on UPDATE policies (require membership in WITH CHECK)
DROP POLICY IF EXISTS documents_update_owner ON public.documents;
CREATE POLICY documents_update_owner ON public.documents
  FOR UPDATE TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (
    owner_user_id = auth.uid()
    AND (family_id IS NULL OR public.is_family_member(family_id))
  );

DROP POLICY IF EXISTS commitments_update_owner_or_caregiver ON public.commitments;
CREATE POLICY commitments_update_owner_or_caregiver ON public.commitments
  FOR UPDATE TO authenticated
  USING (
    public.is_family_member(family_id)
    AND (
      owner_user_id = auth.uid()
      OR (
        visibility = 'family'
        AND public.has_family_role(family_id, ARRAY['admin','guardian','caregiver'])
      )
    )
  )
  WITH CHECK (
    public.is_family_member(family_id)
    AND (
      owner_user_id = auth.uid()
      OR (
        visibility = 'family'
        AND public.has_family_role(family_id, ARRAY['admin','guardian','caregiver'])
      )
    )
  );

DROP POLICY IF EXISTS family_events_update_owner_or_admin ON public.family_events;
CREATE POLICY family_events_update_owner_or_admin ON public.family_events
  FOR UPDATE TO authenticated
  USING (
    public.is_family_member(family_id)
    AND (owner_user_id = auth.uid() OR public.is_family_admin(family_id))
  )
  WITH CHECK (
    public.is_family_member(family_id)
    AND (owner_user_id = auth.uid() OR public.is_family_admin(family_id))
  );

DROP POLICY IF EXISTS memories_update_owner_or_admin ON public.memories;
CREATE POLICY memories_update_owner_or_admin ON public.memories
  FOR UPDATE TO authenticated
  USING (
    public.is_family_member(family_id)
    AND (owner_user_id = auth.uid() OR public.is_family_admin(family_id))
  )
  WITH CHECK (
    public.is_family_member(family_id)
    AND (owner_user_id = auth.uid() OR public.is_family_admin(family_id))
  );

DROP POLICY IF EXISTS stories_update_owner_or_admin ON public.stories;
CREATE POLICY stories_update_owner_or_admin ON public.stories
  FOR UPDATE TO authenticated
  USING (
    public.is_family_member(family_id)
    AND (owner_user_id = auth.uid() OR public.is_family_admin(family_id))
  )
  WITH CHECK (
    public.is_family_member(family_id)
    AND (owner_user_id = auth.uid() OR public.is_family_admin(family_id))
  );

-- 6. HIGH: Storage RLS hardening (check family membership on INSERT, strict UUID parse,
--    and respect item visibility = 'private')
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'objects') THEN
    EXECUTE $pol$
      DROP POLICY IF EXISTS setu_storage_owner_insert ON storage.objects;
      CREATE POLICY setu_storage_owner_insert ON storage.objects
        FOR INSERT TO authenticated
        WITH CHECK (
          bucket_id IN ('setu-memories', 'setu-voice', 'setu-documents', 'setu-storyworld')
          AND (storage.foldername(name))[2] = auth.uid()::text
          AND (
            (storage.foldername(name))[1] = 'personal'
            OR (
              public.try_parse_uuid((storage.foldername(name))[1]) IS NOT NULL
              AND public.is_family_member(public.try_parse_uuid((storage.foldername(name))[1]))
            )
          )
        );

      DROP POLICY IF EXISTS setu_storage_authorized_read ON storage.objects;
      CREATE POLICY setu_storage_authorized_read ON storage.objects
        FOR SELECT TO authenticated
        USING (
          bucket_id IN ('setu-memories', 'setu-voice', 'setu-documents', 'setu-storyworld')
          AND (
            (storage.foldername(name))[2] = auth.uid()::text
            OR (
              public.try_parse_uuid((storage.foldername(name))[1]) IS NOT NULL
              AND public.is_family_member(public.try_parse_uuid((storage.foldername(name))[1]))
              AND (
                (
                  bucket_id = 'setu-memories'
                  AND EXISTS (
                    SELECT 1 FROM public.memory_assets ma
                    JOIN public.memories m ON m.id = ma.memory_id
                    WHERE ma.storage_key = name
                      AND m.visibility = 'family'
                      AND m.family_id = public.try_parse_uuid((storage.foldername(name))[1])
                  )
                )
                OR (
                  bucket_id = 'setu-storyworld'
                  AND (
                    EXISTS (
                      SELECT 1 FROM public.stories s
                      WHERE s.original_audio_key = name
                        AND s.visibility = 'family'
                        AND s.family_id = public.try_parse_uuid((storage.foldername(name))[1])
                    )
                    OR EXISTS (
                      SELECT 1 FROM public.story_scenes sc
                      JOIN public.stories s ON s.id = sc.story_id
                      WHERE (sc.image_storage_key = name OR sc.narration_audio_key = name)
                        AND s.visibility = 'family'
                        AND s.family_id = public.try_parse_uuid((storage.foldername(name))[1])
                    )
                  )
                )
                OR (
                  bucket_id = 'setu-documents'
                  AND EXISTS (
                    SELECT 1 FROM public.documents d
                    WHERE d.storage_key = name
                      AND d.visibility = 'family'
                      AND d.family_id = public.try_parse_uuid((storage.foldername(name))[1])
                      AND public.is_adult_family_member(d.family_id)
                  )
                )
                OR (
                  bucket_id = 'setu-voice'
                  AND EXISTS (
                    SELECT 1 FROM public.voice_assets va
                    WHERE va.storage_key = name
                      AND va.family_id = public.try_parse_uuid((storage.foldername(name))[1])
                      AND public.is_family_member(va.family_id)
                  )
                )
              )
            )
          )
        );
    $pol$;
  END IF;
END
$$;

-- 7. MEDIUM: translation_versions SELECT policy (previously locked out with zero policies)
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
        JOIN public.conversations c ON c.id = msg.conversation_id
        WHERE msg.id = translation_versions.source_id
          AND (
            c.owner_user_id = auth.uid()
            OR (c.visibility = 'family' AND c.family_id IS NOT NULL AND public.is_family_member(c.family_id))
          )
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

-- 8. MEDIUM: conversation_members grant/policy alignment (allow owner to add/remove members cleanly)
DROP POLICY IF EXISTS conversation_members_manage_owner ON public.conversation_members;
CREATE POLICY conversation_members_manage_owner ON public.conversation_members
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_members.conversation_id
        AND c.owner_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_members.conversation_id
        AND c.owner_user_id = auth.uid()
        AND (
          conversation_members.user_id = auth.uid()
          OR (
            c.family_id IS NOT NULL
            AND EXISTS (
              SELECT 1 FROM public.family_memberships fm
              WHERE fm.family_id = c.family_id
                AND fm.user_id = conversation_members.user_id
                AND fm.status = 'active'
            )
          )
        )
    )
  );

-- 9. MEDIUM: document_questions must prove caller owns or can view parent document
DROP POLICY IF EXISTS doc_questions_owner_all ON public.document_questions;
CREATE POLICY doc_questions_owner_all ON public.document_questions
  FOR ALL TO authenticated
  USING (
    asked_by_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_questions.document_id
        AND (
          d.owner_user_id = auth.uid()
          OR (d.family_id IS NOT NULL AND d.visibility = 'family' AND public.is_adult_family_member(d.family_id))
        )
    )
  )
  WITH CHECK (
    asked_by_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_questions.document_id
        AND (
          d.owner_user_id = auth.uid()
          OR (d.family_id IS NOT NULL AND d.visibility = 'family' AND public.is_adult_family_member(d.family_id))
        )
    )
  );

-- 10. MEDIUM: memory_assets and reminders FK ownership checks
DROP POLICY IF EXISTS memory_assets_manage_owner ON public.memory_assets;
CREATE POLICY memory_assets_manage_owner ON public.memory_assets
  FOR ALL TO authenticated
  USING (
    owner_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_assets.memory_id
        AND m.family_id = memory_assets.family_id
        AND (m.owner_user_id = auth.uid() OR public.is_family_admin(m.family_id))
    )
  )
  WITH CHECK (
    owner_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_assets.memory_id
        AND m.family_id = memory_assets.family_id
        AND (m.owner_user_id = auth.uid() OR public.is_family_admin(m.family_id))
    )
  );

DROP POLICY IF EXISTS reminders_owner_all ON public.reminders;
CREATE POLICY reminders_owner_all ON public.reminders
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (
    owner_user_id = auth.uid()
    AND public.is_family_member(family_id)
    AND (
      commitment_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.commitments c
        WHERE c.id = reminders.commitment_id
          AND c.family_id = reminders.family_id
          AND public.is_family_member(c.family_id)
      )
    )
    AND (
      event_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.family_events e
        WHERE e.id = reminders.event_id
          AND e.family_id = reminders.family_id
          AND public.is_family_member(e.family_id)
      )
    )
  );

-- 11. MEDIUM: guard families.admin_user_id reassignment & prevent sole admin self-orphan
CREATE OR REPLACE FUNCTION public.guard_family_admin_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.admin_user_id IS DISTINCT FROM OLD.admin_user_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.family_memberships fm
      WHERE fm.family_id = NEW.id
        AND fm.user_id = NEW.admin_user_id
        AND fm.role = 'admin'
        AND fm.status = 'active'
    ) THEN
      RAISE EXCEPTION 'New family admin must already be an active admin member';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_family_admin_update ON public.families;
CREATE TRIGGER trg_guard_family_admin_update
  BEFORE UPDATE ON public.families
  FOR EACH ROW EXECUTE FUNCTION public.guard_family_admin_update();

DROP POLICY IF EXISTS memberships_delete_admin_or_self ON public.family_memberships;
CREATE POLICY memberships_delete_admin_or_self ON public.family_memberships
  FOR DELETE TO authenticated
  USING (
    (
      public.is_family_admin(family_id)
      AND COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid) <> auth.uid()
    )
    OR (
      user_id = auth.uid()
      AND (
        role <> 'admin'
        OR EXISTS (
          SELECT 1 FROM public.family_memberships other
          WHERE other.family_id = family_memberships.family_id
            AND other.role = 'admin'
            AND other.status = 'active'
            AND other.user_id <> auth.uid()
        )
      )
    )
  );

-- 12. LOW: consent_records integrity trigger (server timestamps & immutable policy_version)
CREATE OR REPLACE FUNCTION public.enforce_consent_record_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.capability_locked AND NEW.granted THEN
    RAISE EXCEPTION 'CAPABILITY_LOCKED: purpose % cannot be granted', NEW.purpose;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.granted AND NOT OLD.granted THEN
      NEW.granted_at := timezone('utc', now());
      NEW.revoked_at := NULL;
    ELSIF NOT NEW.granted AND OLD.granted THEN
      NEW.revoked_at := timezone('utc', now());
    ELSE
      NEW.granted_at := OLD.granted_at;
      NEW.revoked_at := OLD.revoked_at;
    END IF;
    NEW.policy_version := OLD.policy_version;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_consent_record_integrity ON public.consent_records;
CREATE TRIGGER trg_consent_record_integrity
  BEFORE INSERT OR UPDATE ON public.consent_records
  FOR EACH ROW EXECUTE FUNCTION public.enforce_consent_record_integrity();

-- 13. Allow authenticated inserts into commitment_events / audit_events / story_scenes /
--     document_extraction_jobs / provider_usage_records strictly scoped to caller ownership.
DROP POLICY IF EXISTS commitment_events_insert_authorized ON public.commitment_events;
CREATE POLICY commitment_events_insert_authorized ON public.commitment_events
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.commitments c
      WHERE c.id = commitment_events.commitment_id
        AND (
          c.owner_user_id = auth.uid()
          OR (
            c.visibility = 'family'
            AND public.has_family_role(c.family_id, ARRAY['admin','guardian','caregiver'])
          )
        )
    )
  );

DROP POLICY IF EXISTS story_scenes_manage_owner ON public.story_scenes;
CREATE POLICY story_scenes_manage_owner ON public.story_scenes
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_scenes.story_id
        AND (s.owner_user_id = auth.uid() OR public.is_family_admin(s.family_id))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_scenes.story_id
        AND (s.owner_user_id = auth.uid() OR public.is_family_admin(s.family_id))
    )
  );

DROP POLICY IF EXISTS story_jobs_insert_owner ON public.story_processing_jobs;
CREATE POLICY story_jobs_insert_owner ON public.story_processing_jobs
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_processing_jobs.story_id
        AND s.family_id = story_processing_jobs.family_id
        AND s.owner_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS doc_jobs_insert_owner ON public.document_extraction_jobs;
CREATE POLICY doc_jobs_insert_owner ON public.document_extraction_jobs
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_extraction_jobs.document_id
        AND d.owner_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS transcripts_insert_owner ON public.transcripts;
CREATE POLICY transcripts_insert_owner ON public.transcripts
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.voice_assets va
      WHERE va.id = transcripts.voice_asset_id
        AND va.owner_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS translation_versions_insert_authorized ON public.translation_versions;
CREATE POLICY translation_versions_insert_authorized ON public.translation_versions
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      source_table = 'memories'
      AND EXISTS (
        SELECT 1 FROM public.memories m
        WHERE m.id = translation_versions.source_id
          AND (m.owner_user_id = auth.uid() OR public.is_family_admin(m.family_id))
      )
    )
    OR (
      source_table = 'messages'
      AND EXISTS (
        SELECT 1 FROM public.messages msg
        JOIN public.conversations c ON c.id = msg.conversation_id
        WHERE msg.id = translation_versions.source_id
          AND (c.owner_user_id = auth.uid() OR (c.family_id IS NOT NULL AND public.is_family_member(c.family_id)))
      )
    )
    OR (
      source_table = 'stories'
      AND EXISTS (
        SELECT 1 FROM public.stories s
        WHERE s.id = translation_versions.source_id
          AND (s.owner_user_id = auth.uid() OR public.is_family_admin(s.family_id))
      )
    )
    OR (
      source_table = 'documents'
      AND EXISTS (
        SELECT 1 FROM public.documents d
        WHERE d.id = translation_versions.source_id
          AND d.owner_user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS doc_extractions_insert_owner ON public.document_extractions;
CREATE POLICY doc_extractions_insert_owner ON public.document_extractions
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_extractions.document_id
        AND d.owner_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS doc_extractions_update_owner ON public.document_extractions;
CREATE POLICY doc_extractions_update_owner ON public.document_extractions
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_extractions.document_id
        AND d.owner_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = document_extractions.document_id
        AND d.owner_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS audit_events_insert_self ON public.audit_events;
CREATE POLICY audit_events_insert_self ON public.audit_events
  FOR INSERT TO authenticated
  WITH CHECK (
    actor_user_id = auth.uid()
    AND (family_id IS NULL OR public.is_family_member(family_id))
  );

DROP POLICY IF EXISTS provider_usage_insert_self ON public.provider_usage_records;
CREATE POLICY provider_usage_insert_self ON public.provider_usage_records
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (family_id IS NULL OR public.is_family_member(family_id))
  );

-- 14. Ensure authenticated role has least-privilege grants for newly enabled policies
GRANT INSERT ON public.commitment_events TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.story_scenes TO authenticated;
GRANT INSERT ON public.story_processing_jobs TO authenticated;
GRANT INSERT ON public.document_extraction_jobs TO authenticated;
GRANT INSERT, UPDATE ON public.document_extractions TO authenticated;
GRANT INSERT ON public.transcripts TO authenticated;
GRANT INSERT ON public.translation_versions TO authenticated;
GRANT INSERT ON public.audit_events TO authenticated;
GRANT INSERT ON public.provider_usage_records TO authenticated;

-- 15. Atomic family invitation acceptance RPC (SHA-256 token_hash only; enforces expiry & single-use)
CREATE OR REPLACE FUNCTION public.accept_family_invitation(p_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_inv public.family_invitations%ROWTYPE;
  v_member_id uuid;
  v_display text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_token_hash IS NULL OR char_length(p_token_hash) <> 64 THEN
    RAISE EXCEPTION 'INVALID_INVITATION_TOKEN' USING ERRCODE = '22023';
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
    SET status = 'active', updated_at = timezone('utc', now())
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
    'family_id', v_inv.family_id,
    'member_id', v_member_id,
    'role', v_inv.role,
    'status', 'active'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_family_invitation(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_family_invitation(text) TO authenticated;
REVOKE ALL ON FUNCTION public.try_parse_uuid(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.try_parse_uuid(text) TO authenticated;

COMMIT;
