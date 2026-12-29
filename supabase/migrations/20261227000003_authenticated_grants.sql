-- Setu — Explicit Least-Privilege Grants for `authenticated` Role
-- Required on Supabase PostgreSQL 17 where newly created tables do not auto-grant
-- DML privileges to `authenticated`. `anon` receives ZERO access to public tables.
-- All row access remains strictly governed by the 74 RLS policies from Migration 2.

BEGIN;

GRANT USAGE ON SCHEMA public TO authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- Server-managed / append-only / derived tables: SELECT only for authenticated (RLS-scoped)
GRANT SELECT ON
  public.audit_events,
  public.provider_usage_records,
  public.commitment_events,
  public.story_scenes,
  public.story_processing_jobs,
  public.document_extraction_jobs,
  public.document_extractions,
  public.transcripts,
  public.activity_events,
  public.translation_versions
TO authenticated;

-- User-owned profile & consent records: SELECT/UPDATE only (INSERT via auth trigger)
GRANT SELECT, UPDATE ON
  public.profiles,
  public.user_preferences,
  public.consent_records
TO authenticated;

-- User lifecycle requests: SELECT/INSERT only (state transitions server-side)
GRANT SELECT, INSERT ON
  public.privacy_export_requests,
  public.deletion_requests
TO authenticated;

-- Admin-managed invitations: SELECT/INSERT/UPDATE (no client DELETE; status tracked)
GRANT SELECT, INSERT, UPDATE ON
  public.family_invitations
TO authenticated;

-- Core domain tables: full DML strictly bounded by RLS policies
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.families,
  public.family_memberships,
  public.family_relationships,
  public.trusted_contacts,
  public.conversations,
  public.conversation_members,
  public.voice_sessions,
  public.voice_assets,
  public.messages,
  public.commitments,
  public.family_events,
  public.reminders,
  public.memories,
  public.memory_assets,
  public.stories,
  public.safety_analyses,
  public.trusted_contact_shares,
  public.documents,
  public.document_questions,
  public.notifications
TO authenticated;

COMMIT;
