# Setu Database Documentation

Design documentation, schema notes, and RLS matrices for Setu's **PostgreSQL 17** database (hosted on Supabase `setu-dev`).

> **Canonical migrations location:** Runnable SQL migrations live exclusively in [`supabase/migrations/`](../supabase/migrations/) and security test suites live in [`supabase/tests/`](../supabase/tests/). Do not create a second migration folder here.

## Implemented Domain Coverage (`36` Public Tables)
- **Identity & Consent:** `profiles`, `user_preferences`, `consent_records`
- **Family & Invitations:** `families`, `family_memberships`, `family_relationships`, `family_invitations`, `trusted_contacts`
- **Conversations & Voice:** `conversations`, `conversation_members`, `voice_sessions`, `voice_assets`, `messages`, `transcripts`, `translation_versions`
- **Care & Events:** `commitments`, `commitment_events`, `reminders`, `family_events`
- **Memories & StoryWorld:** `memories`, `memory_assets`, `stories`, `story_scenes`, `story_processing_jobs`
- **Documents:** `documents`, `document_extraction_jobs`, `document_extractions`, `document_questions`
- **Safety & Audit:** `safety_analyses`, `trusted_contact_shares`, `notifications`, `activity_events`, `privacy_export_requests`, `deletion_requests`, `audit_events`, `provider_usage_records`

## Existing Reference Files
- [Schema Overview](schema/SCHEMA_OVERVIEW.md)
- [Rollback Notes](schema/ROLLBACK_NOTES.md)
- [RLS Matrix](policies/RLS_MATRIX.md)

## Documentation Links
- [Root README](../README.md) · [Database Architecture](../docs/architecture/DATABASE_ARCHITECTURE.md) · [Authorization & RLS](../docs/security/AUTHORIZATION_AND_RLS.md) · [Privacy & Storage](../docs/security/PRIVACY_AND_STORAGE.md)
