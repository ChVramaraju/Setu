# Setu Relational Schema Overview

**Branch:** `nikhil/database`  
**Canonical Migrations:** `supabase/migrations/`  
**PostgreSQL Version:** 18 (with `pgcrypto`, optional `pgvector` in `extensions`)

## Domain Groups (36 tables)

| Domain | Tables |
| :--- | :--- |
| **Identity & Consent** | `profiles`, `user_preferences`, `consent_records`, `trusted_contacts` |
| **Families & Invites** | `families`, `family_memberships`, `family_relationships`, `family_invitations` |
| **Communication & Voice** | `conversations`, `conversation_members`, `voice_sessions`, `voice_assets`, `messages`, `transcripts`, `translation_versions` |
| **Commitments & Care** | `commitments`, `commitment_events`, `family_events`, `reminders` |
| **Memories & StoryWorld** | `memories`, `memory_assets`, `stories`, `story_scenes`, `story_processing_jobs` |
| **Safety & Documents** | `safety_analyses`, `trusted_contact_shares`, `documents`, `document_extraction_jobs`, `document_extractions`, `document_questions` |
| **Platform & Governance** | `notifications`, `activity_events`, `privacy_export_requests`, `deletion_requests`, `audit_events`, `provider_usage_records` |

## Key Integrity Decisions

- **No plaintext invitation tokens:** `family_invitations.token_hash` stores only a SHA-256 hex digest.
- **Consent-gated storytelling:** `stories.consent_recorded` carries `CHECK (consent_recorded = true)`.
- **Locked high-risk channels:** `consent_records` enforces `CHECK (NOT (capability_locked AND granted))` for `whatsapp_notifications`, `voice_calling`, and `voice_cloning`.
- **Private documents by default:** `documents.visibility` defaults to `'private'`.
- **Idempotency:** `messages.idempotency_key`, `commitments.idempotency_key`, `story_processing_jobs.idempotency_key`, and `document_extraction_jobs.idempotency_key` prevent duplicate retries.
- **Original preservation:** `memories.original_text` and `stories.original_transcript` are stored separately from translated/derived columns.
