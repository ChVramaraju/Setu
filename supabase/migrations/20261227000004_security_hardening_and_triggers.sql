-- Setu additive migration 000004: security hardening, RLS fixes, missing updated_at triggers, and atomic invite acceptance RPC.
-- Do NOT edit already-applied migrations 000001..000003.
-- Status: Pending live apply to setu-dev after review.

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

-- 2. Strict UUID validator helper (prevents 22P02 cast crashes from hyphenated 36-char strings in storage paths)
CREATE OR REPLACE FUNCTION public.try_parse_uuid(p_value text)
RETURNS uuid
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p_value IS NULL OR p_value !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN NULL;
  END IF;
  RETURN p_value::uuid;
END;
$$;

-- 3. CRITICAL IDOR fix: trusted_contact_shares must prove caller owns safety_analysis_id AND recipient belongs to family_id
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

-- 4. HIGH: prevent assistant-role spoofing / foreign sender_user_id in messages
DROP POLICY IF EXISTS messages_insert_authorized ON public.messages;
CREATE POLICY messages_insert_authorized ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_family_member(family_id)
    AND sender_user_id = auth.uid()
    AND sender_role IN ('member', 'guardian', 'elder', 'child', 'user')
  );

-- 5. HIGH: prevent cross-family reassignment on UPDATE policies by requiring is_family_member(family_id) in WITH CHECK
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
      created_by_user_id = auth.uid()
      OR public.has_family_role(family_id, ARRAY['admin','guardian','caregiver'])
    )
  )
  WITH CHECK (
    public.is_family_member(family_id)
    AND (
      created_by_user_id = auth.uid()
      OR public.has_family_role(family_id, ARRAY['admin','guardian','caregiver'])
    )
  );

DROP POLICY IF EXISTS family_events_update_owner_or_admin ON public.family_events;
CREATE POLICY family_events_update_owner_or_admin ON public.family_events
  FOR UPDATE TO authenticated
  USING (
    public.is_family_member(family_id)
    AND (
      created_by_user_id = auth.uid()
      OR public.has_family_role(family_id, ARRAY['admin','guardian','caregiver'])
    )
  )
  WITH CHECK (
    public.is_family_member(family_id)
    AND (
      created_by_user_id = auth.uid()
      OR public.has_family_role(family_id, ARRAY['admin','guardian','caregiver'])
    )
  );

DROP POLICY IF EXISTS memories_update_owner_or_admin ON public.memories;
CREATE POLICY memories_update_owner_or_admin ON public.memories
  FOR UPDATE TO authenticated
  USING (
    public.is_family_member(family_id)
    AND (
      created_by_user_id = auth.uid()
      OR public.has_family_role(family_id, ARRAY['admin'])
    )
  )
  WITH CHECK (
    public.is_family_member(family_id)
    AND (
      created_by_user_id = auth.uid()
      OR public.has_family_role(family_id, ARRAY['admin'])
    )
  );

DROP POLICY IF EXISTS stories_update_owner_or_admin ON public.stories;
CREATE POLICY stories_update_owner_or_admin ON public.stories
  FOR UPDATE TO authenticated
  USING (
    public.is_family_member(family_id)
    AND (
      created_by_user_id = auth.uid()
      OR public.has_family_role(family_id, ARRAY['admin'])
    )
  )
  WITH CHECK (
    public.is_family_member(family_id)
    AND (
      created_by_user_id = auth.uid()
      OR public.has_family_role(family_id, ARRAY['admin'])
    )
  );

-- 6. HIGH: Storage RLS hardening (check family membership on INSERT, safe UUID parse, respect private visibility)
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
              SELECT 1 FROM public.memories m
              JOIN public.memory_assets ma ON ma.memory_id = m.id
              WHERE ma.storage_key = name
                AND m.visibility <> 'private'
            )
          )
          OR (
            bucket_id = 'setu-storyworld'
            AND EXISTS (
              SELECT 1 FROM public.stories s
              WHERE s.family_id = public.try_parse_uuid((storage.foldername(name))[1])
                AND s.visibility <> 'private'
                AND s.output_storage_key = name
            )
          )
          OR (
            bucket_id = 'setu-documents'
            AND EXISTS (
              SELECT 1 FROM public.documents d
              WHERE d.storage_key = name
                AND d.visibility = 'family'
                AND public.is_adult_family_member(d.family_id)
            )
          )
          OR (
            bucket_id = 'setu-voice'
            AND EXISTS (
              SELECT 1 FROM public.voice_assets va
              WHERE va.storage_key = name
                AND public.is_family_member(va.family_id)
            )
          )
        )
      )
    )
  );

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
          AND (m.created_by_user_id = auth.uid() OR (m.visibility <> 'private' AND public.is_family_member(m.family_id)))
      )
    )
    OR (
      source_table = 'messages'
      AND EXISTS (
        SELECT 1 FROM public.messages msg
        WHERE msg.id = translation_versions.source_id
          AND public.is_family_member(msg.family_id)
      )
    )
    OR (
      source_table = 'stories'
      AND EXISTS (
        SELECT 1 FROM public.stories s
        WHERE s.id = translation_versions.source_id
          AND (s.created_by_user_id = auth.uid() OR (s.visibility <> 'private' AND public.is_family_member(s.family_id)))
      )
    )
  );

-- 8. MEDIUM: conversation_members grant/policy alignment (revoke client writes; server/membership flows manage rows)
REVOKE INSERT, UPDATE, DELETE ON public.conversation_members FROM authenticated;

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
    uploaded_by_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_assets.memory_id
        AND (m.created_by_user_id = auth.uid() OR public.has_family_role(m.family_id, ARRAY['admin']))
    )
  )
  WITH CHECK (
    uploaded_by_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.memories m
      WHERE m.id = memory_assets.memory_id
        AND (m.created_by_user_id = auth.uid() OR public.has_family_role(m.family_id, ARRAY['admin']))
    )
  );

DROP POLICY IF EXISTS reminders_owner_all ON public.reminders;
CREATE POLICY reminders_owner_all ON public.reminders
  FOR ALL TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (
    owner_user_id = auth.uid()
    AND (family_id IS NULL OR public.is_family_member(family_id))
    AND (
      commitment_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.commitments c
        WHERE c.id = reminders.commitment_id
          AND public.is_family_member(c.family_id)
      )
    )
    AND (
      event_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.family_events e
        WHERE e.id = reminders.event_id
          AND public.is_family_member(e.family_id)
      )
    )
  );

-- 11. MEDIUM: guard families.admin_user_id reassignment & prevent sole admin self-orphan
CREATE OR REPLACE FUNCTION public.guard_family_admin_update()
RETURNS trigger
LANGUAGE plpgsql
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
      public.has_family_role(family_id, ARRAY['admin'])
      AND user_id <> auth.uid()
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

-- 12. LOW: consent_records integrity trigger (server timestamps & immutable policy_version on client update)
CREATE OR REPLACE FUNCTION public.enforce_consent_record_integrity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.capability_locked AND NEW.granted THEN
    RAISE EXCEPTION 'CAPABILITY_LOCKED: purpose % cannot be granted', NEW.purpose;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.granted AND NOT OLD.granted THEN
      NEW.granted_at := now();
      NEW.revoked_at := NULL;
    ELSIF NOT NEW.granted AND OLD.granted THEN
      NEW.revoked_at := now();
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

-- 13. Atomic family invitation acceptance RPC (accepts SHA-256 token_hash only; enforces expiry & single-use)
CREATE OR REPLACE FUNCTION public.accept_family_invitation(p_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_inv public.family_invitations%ROWTYPE;
  v_member_id uuid;
  v_display text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  IF p_token_hash IS NULL OR char_length(p_token_hash) <> 64 THEN
    RAISE EXCEPTION 'INVALID_INVITATION_TOKEN';
  END IF;

  SELECT * INTO v_inv
  FROM public.family_invitations
  WHERE token_hash = p_token_hash
    AND status = 'pending'
    AND expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITATION_NOT_FOUND_OR_EXPIRED';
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
    COALESCE(NULLIF(v_display, ''), v_inv.recipient_name),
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
    SET status = 'active', updated_at = now()
  RETURNING id INTO v_member_id;

  UPDATE public.family_invitations
  SET status = 'accepted', accepted_by_user_id = v_uid, accepted_at = now(), updated_at = now()
  WHERE id = v_inv.id;

  INSERT INTO public.activity_events (family_id, actor_user_id, event_type, summary)
  VALUES (
    v_inv.family_id,
    v_uid,
    'member_joined',
    COALESCE(NULLIF(v_display, ''), v_inv.recipient_name) || ' joined the family circle'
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
