-- Setu — Initial Relational Schema (PostgreSQL 18 / Supabase)
-- Canonical migration directory: supabase/migrations/ (per supabase/config.toml & docs/DATABASE_DESIGN.md)
-- Branch ownership: nikhil/database
--
-- Design invariants:
--   1. All timestamps are UTC (`timestamptz`). User timezone preferences live on `profiles`.
--   2. Every family-owned record carries `family_id` and explicit owner/creator ownership.
--   3. Narrower item visibility (`private` vs `family`) overrides family membership.
--   4. Original audio/text in memories & stories is stored separately from translations/drafts.
--   5. Binary media lives in private Supabase Storage; relational tables store metadata only.
--   6. Capability-locked consent purposes (`whatsapp_notifications`, `voice_calling`,
--      `voice_cloning`) default to FALSE and cannot be self-enabled by clients.
--   7. Plaintext invitation tokens are NEVER stored — only SHA-256 `token_hash`.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Safely enable pgvector when available in the host PostgreSQL / Supabase environment.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'vector') THEN
    CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA extensions;
  END IF;
END
$$;

-- Updated-at trigger helper pinned to an explicit search_path.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

-- =============================================================================
-- 1. IDENTITY, PREFERENCES & CONSENT
-- =============================================================================

CREATE TABLE public.profiles (
  id                  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name        text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 120),
  email               text NOT NULL UNIQUE CHECK (char_length(email) BETWEEN 3 AND 320),
  photo_storage_key   text,
  preferred_language  text NOT NULL DEFAULT 'en-IN'
                      CHECK (preferred_language IN (
                        'en-IN','hi-IN','te-IN','ta-IN','kn-IN','ml-IN','mr-IN','bn-IN','gu-IN','pa-IN'
                      )),
  time_zone           text NOT NULL DEFAULT 'Asia/Kolkata' CHECK (char_length(time_zone) BETWEEN 1 AND 64),
  theme               text NOT NULL DEFAULT 'dark' CHECK (theme IN ('dark','light','system')),
  large_text          boolean NOT NULL DEFAULT false,
  simplified_mode     boolean NOT NULL DEFAULT false,
  reduced_motion      boolean NOT NULL DEFAULT false,
  high_contrast       boolean NOT NULL DEFAULT false,
  profile_visibility  text NOT NULL DEFAULT 'family' CHECK (profile_visibility IN ('family','private')),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.user_preferences (
  user_id                         uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  speak_responses                 boolean NOT NULL DEFAULT true,
  recording_consent_default       boolean NOT NULL DEFAULT true,
  allow_authorized_search         boolean NOT NULL DEFAULT true,
  allow_pre_call_context          boolean NOT NULL DEFAULT true,
  share_safety_alerts_with_trusted boolean NOT NULL DEFAULT true,
  approved_location_reminders     boolean NOT NULL DEFAULT false,
  quiet_hours_start               time,
  quiet_hours_end                 time,
  updated_at                      timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.consent_records (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  purpose             text NOT NULL CHECK (purpose IN (
                        'voice_processing',
                        'ai_assisted_features',
                        'family_info_sharing',
                        'notifications',
                        'whatsapp_notifications',
                        'voice_calling',
                        'voice_cloning'
                      )),
  granted             boolean NOT NULL DEFAULT false,
  capability_locked   boolean NOT NULL DEFAULT false,
  lock_reason         text,
  policy_version      text NOT NULL DEFAULT '2026-12-v1',
  source              text NOT NULL DEFAULT 'user_settings'
                      CHECK (source IN ('user_settings','onboarding','api','system_default')),
  granted_at          timestamptz,
  revoked_at          timestamptz,
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (user_id, purpose),
  -- Safety invariant: capability-locked purposes (WhatsApp, Voice Calling, Voice Cloning)
  -- can never hold granted=true while locked.
  CHECK (NOT (capability_locked AND granted))
);

CREATE TRIGGER trg_consent_records_updated_at
  BEFORE UPDATE ON public.consent_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-bootstrap profile, preferences & default consent rows when an auth user signs up.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_name text;
BEGIN
  v_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, 'member'), '@', 1), ''),
    'Member'
  );

  INSERT INTO public.profiles (id, display_name, email)
  VALUES (NEW.id, left(v_name, 120), COALESCE(NEW.email, NEW.id::text || '@placeholder.invalid'))
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.consent_records (user_id, purpose, granted, capability_locked, lock_reason, source)
  VALUES
    (NEW.id, 'voice_processing', false, false, NULL, 'system_default'),
    (NEW.id, 'ai_assisted_features', false, false, NULL, 'system_default'),
    (NEW.id, 'family_info_sharing', false, false, NULL, 'system_default'),
    (NEW.id, 'notifications', true, false, NULL, 'system_default'),
    (NEW.id, 'whatsapp_notifications', false, true, 'Provider integration awaiting approval and configuration.', 'system_default'),
    (NEW.id, 'voice_calling', false, true, 'Telephony integration awaiting approval and consent verification.', 'system_default'),
    (NEW.id, 'voice_cloning', false, true, 'Disabled by default under Setu safety policy.', 'system_default')
  ON CONFLICT (user_id, purpose) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- 2. FAMILIES, MEMBERSHIPS, RELATIONSHIPS & INVITATIONS
-- =============================================================================

CREATE TABLE public.families (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  description         text CHECK (description IS NULL OR char_length(description) <= 500),
  symbol              text NOT NULL DEFAULT 'bridge' CHECK (symbol IN ('bridge','tree','lamp','lotus')),
  photo_storage_key   text,
  default_language    text NOT NULL DEFAULT 'en-IN'
                      CHECK (default_language IN (
                        'en-IN','hi-IN','te-IN','ta-IN','kn-IN','ml-IN','mr-IN','bn-IN','gu-IN','pa-IN'
                      )),
  admin_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_families_updated_at
  BEFORE UPDATE ON public.families
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_families_admin_user ON public.families(admin_user_id);

CREATE TABLE public.family_memberships (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id                 uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id                   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  display_name              text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 120),
  relationship_label        text NOT NULL CHECK (char_length(trim(relationship_label)) BETWEEN 1 AND 64),
  role                      text NOT NULL CHECK (role IN ('admin','adult','guardian','child','caregiver','trusted')),
  preferred_language        text NOT NULL DEFAULT 'en-IN'
                            CHECK (preferred_language IN (
                              'en-IN','hi-IN','te-IN','ta-IN','kn-IN','ml-IN','mr-IN','bn-IN','gu-IN','pa-IN'
                            )),
  contact_preference        text NOT NULL DEFAULT 'voice-note'
                            CHECK (contact_preference IN ('voice-note','phone-call','text','in-person')),
  bio                       text CHECK (bio IS NULL OR char_length(bio) <= 400),
  birthday                  date,
  photo_storage_key         text,
  status                    text NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active','invited','suspended','revoked')),
  -- Granular permission flags aligned with FamilyPermissionsContract
  can_view_shared_memories  boolean NOT NULL DEFAULT true,
  can_include_in_briefings  boolean NOT NULL DEFAULT true,
  can_receive_safety_alerts boolean NOT NULL DEFAULT false,
  can_manage_care_events    boolean NOT NULL DEFAULT false,
  can_view_shared_documents boolean NOT NULL DEFAULT false,
  joined_at                 timestamptz NOT NULL DEFAULT timezone('utc', now()),
  revoked_at                timestamptz,
  updated_at                timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (family_id, user_id)
);

CREATE TRIGGER trg_family_memberships_updated_at
  BEFORE UPDATE ON public.family_memberships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_memberships_family_status ON public.family_memberships(family_id, status);
CREATE INDEX idx_memberships_user_status ON public.family_memberships(user_id, status) WHERE user_id IS NOT NULL;

CREATE TABLE public.family_relationships (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  from_member_id      uuid NOT NULL REFERENCES public.family_memberships(id) ON DELETE CASCADE,
  to_member_id        uuid NOT NULL REFERENCES public.family_memberships(id) ON DELETE CASCADE,
  relation_type       text NOT NULL CHECK (char_length(trim(relation_type)) BETWEEN 1 AND 64),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CHECK (from_member_id <> to_member_id),
  UNIQUE (family_id, from_member_id, to_member_id, relation_type)
);

CREATE INDEX idx_relationships_family ON public.family_relationships(family_id);

CREATE TABLE public.family_invitations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  invited_by_user_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_name      text NOT NULL CHECK (char_length(trim(recipient_name)) BETWEEN 1 AND 120),
  recipient_email     text NOT NULL CHECK (char_length(recipient_email) BETWEEN 3 AND 320),
  relationship_label  text NOT NULL CHECK (char_length(trim(relationship_label)) BETWEEN 1 AND 64),
  role                text NOT NULL CHECK (role IN ('admin','adult','guardian','child','caregiver','trusted')),
  -- Never store plaintext invite token; store SHA-256 hex digest only.
  token_hash          text NOT NULL UNIQUE CHECK (char_length(token_hash) = 64),
  status              text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','accepted','rejected','cancelled','expired','revoked')),
  expires_at          timestamptz NOT NULL,
  accepted_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  accepted_at         timestamptz,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_family_invitations_updated_at
  BEFORE UPDATE ON public.family_invitations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_invitations_family_status ON public.family_invitations(family_id, status);
CREATE INDEX idx_invitations_email_status ON public.family_invitations(lower(recipient_email), status);

CREATE TABLE public.trusted_contacts (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_id           uuid REFERENCES public.families(id) ON DELETE CASCADE,
  contact_name        text NOT NULL CHECK (char_length(trim(contact_name)) BETWEEN 1 AND 120),
  relation_label      text NOT NULL CHECK (char_length(trim(relation_label)) BETWEEN 1 AND 80),
  phone_number        text NOT NULL CHECK (char_length(trim(phone_number)) BETWEEN 5 AND 32),
  is_emergency_ref    boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_trusted_contacts_updated_at
  BEFORE UPDATE ON public.trusted_contacts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_trusted_contacts_owner ON public.trusted_contacts(owner_user_id);

-- =============================================================================
-- 3. COMMUNICATION, CONVERSATIONS & VOICE SESSIONS
-- =============================================================================

CREATE TABLE public.conversations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind                text NOT NULL CHECK (kind IN ('family_channel','direct','assistant_thread')),
  title               text CHECK (title IS NULL OR char_length(title) <= 160),
  visibility          text NOT NULL DEFAULT 'family' CHECK (visibility IN ('family','private')),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_conversations_family ON public.conversations(family_id, created_at DESC);
CREATE INDEX idx_conversations_owner ON public.conversations(owner_user_id, created_at DESC);

CREATE TABLE public.conversation_members (
  conversation_id     uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at           timestamptz NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE public.voice_sessions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_id           uuid REFERENCES public.families(id) ON DELETE CASCADE,
  locale              text NOT NULL DEFAULT 'en-IN',
  provider            text NOT NULL CHECK (provider IN ('sarvam-realtime','browser-fallback')),
  state               text NOT NULL DEFAULT 'idle'
                      CHECK (state IN ('idle','listening','processing','speaking','paused','interrupted','error','disconnected')),
  started_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  ended_at            timestamptz
);

CREATE INDEX idx_voice_sessions_user ON public.voice_sessions(user_id, started_at DESC);

CREATE TABLE public.voice_assets (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_bucket      text NOT NULL DEFAULT 'setu-voice',
  storage_key         text NOT NULL UNIQUE,
  mime_type           text NOT NULL,
  size_bytes          bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 26214400),
  duration_ms         integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  sha256_checksum     text,
  retention_state     text NOT NULL DEFAULT 'active' CHECK (retention_state IN ('active','pending_deletion','deleted')),
  consent_confirmed   boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_voice_assets_owner ON public.voice_assets(owner_user_id);
CREATE INDEX idx_voice_assets_family ON public.voice_assets(family_id) WHERE family_id IS NOT NULL;

CREATE TABLE public.messages (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id     uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  family_id           uuid REFERENCES public.families(id) ON DELETE CASCADE,
  sender_user_id      uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  sender_role         text NOT NULL DEFAULT 'user' CHECK (sender_role IN ('user','assistant','system')),
  kind                text NOT NULL DEFAULT 'text' CHECK (kind IN ('text','voice','announcement')),
  original_language   text NOT NULL DEFAULT 'en-IN',
  original_content    text NOT NULL CHECK (char_length(original_content) <= 8000),
  translated_content  text CHECK (translated_content IS NULL OR char_length(translated_content) <= 8000),
  voice_asset_id      uuid REFERENCES public.voice_assets(id) ON DELETE SET NULL,
  idempotency_key     text UNIQUE,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_messages_conversation_time ON public.messages(conversation_id, created_at DESC);
CREATE INDEX idx_messages_family_time ON public.messages(family_id, created_at DESC) WHERE family_id IS NOT NULL;

CREATE TABLE public.transcripts (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  voice_asset_id      uuid NOT NULL REFERENCES public.voice_assets(id) ON DELETE CASCADE,
  provider            text NOT NULL,
  model_version       text,
  detected_language   text NOT NULL,
  text                text NOT NULL,
  confidence          numeric(4,3) CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE public.translation_versions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_table        text NOT NULL CHECK (source_table IN ('messages','memories','stories','documents')),
  source_id           uuid NOT NULL,
  target_language     text NOT NULL,
  translated_text     text NOT NULL,
  provider            text NOT NULL,
  model_version       text,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (source_table, source_id, target_language, provider)
);

CREATE INDEX idx_translations_lookup ON public.translation_versions(source_table, source_id, target_language);

-- =============================================================================
-- 4. COMMITMENTS, REMINDERS & FAMILY EVENTS
-- =============================================================================

CREATE TABLE public.commitments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  owner_member_id     uuid REFERENCES public.family_memberships(id) ON DELETE SET NULL,
  title               text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  requested_by        text,
  due_at              timestamptz,
  due_label           text NOT NULL DEFAULT 'Upcoming',
  category            text NOT NULL CHECK (category IN ('promise','task','reminder','bill','travel','follow-up','medication')),
  visibility          text NOT NULL DEFAULT 'family' CHECK (visibility IN ('family','private')),
  status              text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','cancelled','rescheduled')),
  source              text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','voice-extracted','message-extracted')),
  source_label        text NOT NULL DEFAULT 'Added manually',
  idempotency_key     text UNIQUE,
  completed_at        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_commitments_updated_at
  BEFORE UPDATE ON public.commitments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_commitments_family_status ON public.commitments(family_id, status, due_at);
CREATE INDEX idx_commitments_owner ON public.commitments(owner_user_id, status);

CREATE TABLE public.commitment_events (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_id       uuid NOT NULL REFERENCES public.commitments(id) ON DELETE CASCADE,
  actor_user_id       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type          text NOT NULL CHECK (event_type IN ('created','updated','rescheduled','completed','cancelled','reopened')),
  note                text,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_commitment_events_commitment ON public.commitment_events(commitment_id, created_at DESC);

CREATE TABLE public.family_events (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title               text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  event_date          date NOT NULL,
  date_label          text NOT NULL,
  category            text NOT NULL CHECK (category IN ('birthday','anniversary','appointment','gathering','reminder','celebration')),
  visibility          text NOT NULL DEFAULT 'family' CHECK (visibility IN ('family','private')),
  notes               text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_family_events_updated_at
  BEFORE UPDATE ON public.family_events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_family_events_family_date ON public.family_events(family_id, event_date);

CREATE TABLE public.reminders (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  commitment_id       uuid REFERENCES public.commitments(id) ON DELETE CASCADE,
  event_id            uuid REFERENCES public.family_events(id) ON DELETE CASCADE,
  title               text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 240),
  schedule_label      text NOT NULL,
  channel             text NOT NULL DEFAULT 'in-app'
                      CHECK (channel IN ('in-app','push','whatsapp-locked','voice-call-locked')),
  category            text NOT NULL DEFAULT 'general'
                      CHECK (category IN ('medication','appointment','birthday','bill','general')),
  enabled             boolean NOT NULL DEFAULT true,
  next_trigger_at     timestamptz,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CHECK (channel IN ('in-app','push') OR NOT enabled)
);

CREATE TRIGGER trg_reminders_updated_at
  BEFORE UPDATE ON public.reminders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_reminders_owner_next ON public.reminders(owner_user_id, enabled, next_trigger_at);

-- =============================================================================
-- 5. MEMORIES & STORYWORLD
-- =============================================================================

CREATE TABLE public.memories (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title               text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  category            text NOT NULL CHECK (category IN ('story','voice-note','photo','recipe','tradition','milestone')),
  creator_name        text NOT NULL,
  original_language   text NOT NULL DEFAULT 'en-IN',
  original_text       text NOT NULL,
  translated_text     text,
  visibility          text NOT NULL DEFAULT 'family' CHECK (visibility IN ('family','private')),
  favorite            boolean NOT NULL DEFAULT false,
  tags                text[] NOT NULL DEFAULT '{}',
  memory_year         integer CHECK (memory_year IS NULL OR (memory_year BETWEEN 1850 AND 2200)),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_memories_updated_at
  BEFORE UPDATE ON public.memories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_memories_family_visibility ON public.memories(family_id, visibility, created_at DESC);
CREATE INDEX idx_memories_owner ON public.memories(owner_user_id);

CREATE TABLE public.memory_assets (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  memory_id           uuid NOT NULL REFERENCES public.memories(id) ON DELETE CASCADE,
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  asset_kind          text NOT NULL CHECK (asset_kind IN ('image','audio','document')),
  storage_bucket      text NOT NULL DEFAULT 'setu-memories',
  storage_key         text NOT NULL UNIQUE,
  mime_type           text NOT NULL,
  size_bytes          bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 26214400),
  sha256_checksum     text,
  retention_state     text NOT NULL DEFAULT 'active' CHECK (retention_state IN ('active','pending_deletion','deleted')),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE public.stories (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title               text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 200),
  narrator_name       text NOT NULL,
  original_language   text NOT NULL DEFAULT 'en-IN',
  original_audio_key  text,
  original_transcript text NOT NULL,
  english_translation text,
  -- Hard safety rule: elders' stories require explicit recorded consent.
  consent_recorded    boolean NOT NULL CHECK (consent_recorded = true),
  storyboard_approved boolean NOT NULL DEFAULT false,
  overall_status      text NOT NULL DEFAULT 'draft'
                      CHECK (overall_status IN ('draft','processing','needs_review','published','failed')),
  visibility          text NOT NULL DEFAULT 'family' CHECK (visibility IN ('family','private')),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_stories_updated_at
  BEFORE UPDATE ON public.stories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_stories_family_visibility ON public.stories(family_id, visibility, created_at DESC);

CREATE TABLE public.story_scenes (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id            uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  scene_order         integer NOT NULL CHECK (scene_order >= 0),
  title               text NOT NULL,
  caption             text NOT NULL,
  image_storage_key   text,
  narration_audio_key text,
  ai_labelled         boolean NOT NULL DEFAULT true,
  approved            boolean NOT NULL DEFAULT false,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (story_id, scene_order)
);

CREATE TABLE public.story_processing_jobs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  story_id            uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  step_key            text NOT NULL CHECK (step_key IN (
                        'audio_received',
                        'speech_transcription',
                        'language_translation',
                        'story_understanding',
                        'scene_generation',
                        'narration_generation',
                        'final_published'
                      )),
  status              text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','in_progress','completed','failed','awaiting_backend')),
  provider            text,
  error_code          text,
  idempotency_key     text UNIQUE,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (story_id, step_key)
);

CREATE TRIGGER trg_story_jobs_updated_at
  BEFORE UPDATE ON public.story_processing_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- 6. SAFETY (SCAM SHIELD) & DOCUMENTS
-- =============================================================================

CREATE TABLE public.safety_analyses (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submitted_text_hash text NOT NULL,
  submitted_excerpt   text CHECK (submitted_excerpt IS NULL OR char_length(submitted_excerpt) <= 1000),
  submitted_url       text,
  language            text NOT NULL DEFAULT 'en-IN',
  risk_category       text NOT NULL CHECK (risk_category IN ('low_risk','needs_attention','high_risk','unable_to_determine')),
  indicators          jsonb NOT NULL DEFAULT '[]'::jsonb,
  explanation         text NOT NULL,
  safe_next_steps     jsonb NOT NULL DEFAULT '[]'::jsonb,
  analysis_source     text NOT NULL CHECK (analysis_source IN ('sarvam-105b','local-heuristic','illustrative-demo')),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_safety_analyses_owner ON public.safety_analyses(owner_user_id, created_at DESC);

CREATE TABLE public.trusted_contact_shares (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  safety_analysis_id  uuid NOT NULL REFERENCES public.safety_analyses(id) ON DELETE CASCADE,
  family_id           uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  shared_by_user_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  shared_with_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  note                text CHECK (note IS NULL OR char_length(note) <= 400),
  revoked_at          timestamptz,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  UNIQUE (safety_analysis_id, shared_with_user_id)
);

CREATE INDEX idx_trusted_shares_recipient ON public.trusted_contact_shares(shared_with_user_id) WHERE revoked_at IS NULL;

CREATE TABLE public.documents (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid REFERENCES public.families(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_name           text NOT NULL CHECK (char_length(trim(file_name)) BETWEEN 1 AND 255),
  mime_type           text NOT NULL,
  size_bytes          bigint NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 26214400),
  storage_bucket      text NOT NULL DEFAULT 'setu-documents',
  storage_key         text UNIQUE,
  sha256_checksum     text,
  category            text NOT NULL DEFAULT 'general'
                      CHECK (category IN ('insurance','medical','prescription','bank','pension','utility','identity','notice','general')),
  -- Privacy by default: documents stay private unless explicitly shared.
  visibility          text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','family')),
  status              text NOT NULL DEFAULT 'ready'
                      CHECK (status IN ('ready','uploading','processing','completed','failed')),
  retention_state     text NOT NULL DEFAULT 'active' CHECK (retention_state IN ('active','pending_deletion','deleted')),
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_documents_owner ON public.documents(owner_user_id, created_at DESC);
CREATE INDEX idx_documents_family_visibility ON public.documents(family_id, visibility) WHERE family_id IS NOT NULL;

CREATE TABLE public.document_extraction_jobs (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id         uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  owner_user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status              text NOT NULL DEFAULT 'queued'
                      CHECK (status IN ('queued','processing','succeeded','failed','cancelled')),
  provider            text,
  error_code          text,
  idempotency_key     text UNIQUE,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE public.document_extractions (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id               uuid NOT NULL UNIQUE REFERENCES public.documents(id) ON DELETE CASCADE,
  summary                   text NOT NULL,
  summary_language          text NOT NULL DEFAULT 'en-IN',
  detected_dates            jsonb NOT NULL DEFAULT '[]'::jsonb,
  detected_amounts          jsonb NOT NULL DEFAULT '[]'::jsonb,
  important_clauses         jsonb NOT NULL DEFAULT '[]'::jsonb,
  questions_for_professional jsonb NOT NULL DEFAULT '[]'::jsonb,
  page_references           jsonb NOT NULL DEFAULT '[]'::jsonb,
  source                    text NOT NULL CHECK (source IN ('sarvam-vision','local-extraction','illustrative-demo')),
  created_at                timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at                timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE public.document_questions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id         uuid NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  asked_by_user_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question            text NOT NULL CHECK (char_length(trim(question)) BETWEEN 1 AND 1000),
  answer              text NOT NULL,
  evidence_pages      jsonb NOT NULL DEFAULT '[]'::jsonb,
  source              text NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- =============================================================================
-- 7. NOTIFICATIONS, ACTIVITY, GOVERNANCE & OBSERVABILITY
-- =============================================================================

CREATE TABLE public.notifications (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  family_id           uuid REFERENCES public.families(id) ON DELETE CASCADE,
  category            text NOT NULL CHECK (category IN (
                        'family','commitments','reminders','story_processing','invitations','security','documents','account'
                      )),
  title               text NOT NULL,
  detail              text NOT NULL,
  href                text,
  read_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, created_at DESC) WHERE read_at IS NULL;

CREATE TABLE public.activity_events (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id           uuid REFERENCES public.families(id) ON DELETE CASCADE,
  actor_user_id       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type          text NOT NULL,
  schema_version      text NOT NULL DEFAULT '1.0',
  payload             jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at         timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_activity_family_time ON public.activity_events(family_id, occurred_at DESC) WHERE family_id IS NOT NULL;

CREATE TABLE public.privacy_export_requests (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status              text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','ready','failed','expired')),
  export_storage_key  text,
  expires_at          timestamptz,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE public.deletion_requests (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scope               text NOT NULL DEFAULT 'account' CHECK (scope IN ('account','family_data','voice_assets','documents')),
  status              text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','confirmed','processing','completed','cancelled')),
  reason              text,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

-- Audit log stores minimized metadata ONLY — never OTPs, passwords, raw audio, or full documents.
CREATE TABLE public.audit_events (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id       uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  family_id           uuid REFERENCES public.families(id) ON DELETE SET NULL,
  action              text NOT NULL,
  resource_type       text NOT NULL,
  resource_id         uuid,
  request_id          text,
  metadata            jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_audit_family_time ON public.audit_events(family_id, created_at DESC) WHERE family_id IS NOT NULL;
CREATE INDEX idx_audit_actor_time ON public.audit_events(actor_user_id, created_at DESC) WHERE actor_user_id IS NOT NULL;

CREATE TABLE public.provider_usage_records (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  family_id           uuid REFERENCES public.families(id) ON DELETE SET NULL,
  provider            text NOT NULL,
  model_name          text NOT NULL,
  capability          text NOT NULL CHECK (capability IN ('stt','tts','translate','llm','vision')),
  input_units         integer NOT NULL DEFAULT 0 CHECK (input_units >= 0),
  output_units        integer NOT NULL DEFAULT 0 CHECK (output_units >= 0),
  latency_ms          integer CHECK (latency_ms IS NULL OR latency_ms >= 0),
  status              text NOT NULL CHECK (status IN ('succeeded','failed','timeout','rate_limited')),
  request_id          text,
  created_at          timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_provider_usage_time ON public.provider_usage_records(created_at DESC);

-- =============================================================================
-- 8. ATOMIC DOMAIN FUNCTIONS
-- =============================================================================

-- Atomically create a family and register the authenticated caller as active admin.
CREATE OR REPLACE FUNCTION public.create_family_with_admin(
  p_name text,
  p_symbol text DEFAULT 'bridge',
  p_default_language text DEFAULT 'en-IN',
  p_description text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_family_id uuid;
  v_display_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT display_name INTO v_display_name FROM public.profiles WHERE id = v_uid;
  IF v_display_name IS NULL THEN
    RAISE EXCEPTION 'Profile not found for caller' USING ERRCODE = '23503';
  END IF;

  INSERT INTO public.families (name, description, symbol, default_language, admin_user_id)
  VALUES (trim(p_name), p_description, p_symbol, p_default_language, v_uid)
  RETURNING id INTO v_family_id;

  INSERT INTO public.family_memberships (
    family_id, user_id, display_name, relationship_label, role, preferred_language,
    status, can_view_shared_memories, can_include_in_briefings,
    can_receive_safety_alerts, can_manage_care_events, can_view_shared_documents
  )
  VALUES (
    v_family_id, v_uid, v_display_name, 'Admin', 'admin', p_default_language,
    'active', true, true, true, true, true
  );

  INSERT INTO public.audit_events (actor_user_id, family_id, action, resource_type, resource_id)
  VALUES (v_uid, v_family_id, 'family.created', 'families', v_family_id);

  RETURN v_family_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_family_with_admin(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_family_with_admin(text, text, text, text) TO authenticated;

COMMIT;
