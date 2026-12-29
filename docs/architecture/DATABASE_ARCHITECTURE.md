# Database Architecture

Setu uses **Supabase PostgreSQL 17** (`setu-dev`, region `ap-south-1`). Canonical migrations live exclusively in `supabase/migrations/`; SQLAlchemy ORM mirrors reside in `apps/api/app/models/entities.py`.

## Schema Overview — 36 Public Tables

All `36` tables have Row Level Security enabled (`deny by default`):

| Domain | Tables |
| --- | --- |
| **Identity & Consent** (`3`) | `profiles`, `user_preferences`, `consent_records` |
| **Family & Invitations** (`5`) | `families`, `family_memberships`, `family_relationships`, `family_invitations`, `trusted_contacts` |
| **Conversations & Voice** (`6`) | `conversations`, `conversation_members`, `voice_sessions`, `voice_assets`, `messages`, `transcripts` |
| **Multilingual** (`1`) | `translation_versions` |
| **Care & Events** (`4`) | `commitments`, `commitment_events`, `reminders`, `family_events` |
| **Memories & StoryWorld** (`5`) | `memories`, `memory_assets`, `stories`, `story_scenes`, `story_processing_jobs` |
| **Document Companion** (`4`) | `documents`, `document_extraction_jobs`, `document_extractions`, `document_questions` |
| **Scam Shield** (`2`) | `safety_analyses`, `trusted_contact_shares` |
| **Notifications & Activity** (`2`) | `notifications`, `activity_events` |
| **Privacy & Observability** (`4`) | `privacy_export_requests`, `deletion_requests`, `audit_events`, `provider_usage_records` |

## Migration Inventory (`supabase/migrations/`)

| Migration | Purpose | Live `setu-dev` Status |
| --- | --- | :---: |
| `20261227000001_initial_schema.sql` | Creates all 36 tables, constraints, indexes, and base buckets | **Applied** |
| `20261227000002_rls_and_storage_policies.sql` | Enables RLS, adds recursion-safe helpers, creates 74 initial policies + `setu-storyworld` bucket | **Applied** |
| `20261227000003_authenticated_grants.sql` | Grants `authenticated` table privileges | **Applied** |
| `20261227000004_security_hardening_and_triggers.sql` | Hardens triggers, `accept_family_invitation`, sole-admin guard, policies | **Applied** |
| `20261227000005_fix_conversation_rls_recursion.sql` | Breaks policy recursion on conversations/members | **Applied** |
| `20261227000006_fix_safety_rls_recursion.sql` | Breaks policy recursion on safety analyses/shares | **Applied** |
| `20261227000007_story_jobs_update_policy.sql` | Least-privilege column-level UPDATE policy on `story_processing_jobs` | **Applied & Verified** |
| `20261227000008_revoke_excess_authenticated_privileges.sql` | Revokes unnecessary `REFERENCES`, `TRIGGER`, `TRUNCATE` from `authenticated` | **Committed — Unapplied** *(awaiting owner approval)* |
| `20261227000009_revoke_maintain_from_authenticated.sql` | Revokes PostgreSQL 17 `MAINTAIN` privilege from `authenticated` | **Committed — Unapplied** *(awaiting owner approval)* |
| `20261227000010_recipient_scoped_invitations.sql` | Recipient-scoped pending invitation lookup/accept/decline RPCs | **Applied & Live-Verified** |

Policy count across migrations: `108` `CREATE POLICY` minus `37` `DROP POLICY` = **`71` active policies**.

## Private Storage Buckets (`4`)

| Bucket | Allowed MIME Types | Key Pattern |
| --- | --- | --- |
| `setu-memories` | `image/{jpeg,png,webp}`, `audio/{webm,mpeg,mp4,wav,ogg}` | `<family_id>/<owner_user_id>/<object_id>-<name>` |
| `setu-voice` | `audio/{webm,mpeg,mp4,wav,ogg}` | `<family_id_or_personal>/<owner_user_id>/<object_id>-<name>` |
| `setu-documents` | `application/pdf`, `image/{jpeg,png,webp}`, `text/{plain,csv}` | `<family_id_or_personal>/<owner_user_id>/<object_id>-<name>` |
| `setu-storyworld` | `image/{jpeg,png,webp}`, `audio/{webm,mpeg,mp4,wav}`, `video/mp4` | `<family_id>/<owner_user_id>/<object_id>-<name>` |

All buckets are strictly private (`public = false`) with `25 MiB` (`26,214,400` bytes) API upload cap and path-traversal validation (`is_private_family_object_key`).

## SQL Verification Suites (`supabase/tests/`)
- `rls_isolation_test.sql`
- `story_jobs_rls_test.sql`
- `invitations_rls_test.sql`
- `excess_privileges_test.sql`
- `maintain_privilege_test.sql`

See [Authorization & RLS](../security/AUTHORIZATION_AND_RLS.md) and [database/schema/SCHEMA_OVERVIEW.md](../../database/schema/SCHEMA_OVERVIEW.md).
