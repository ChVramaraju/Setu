# Setu Database Design

**Status:** Logical domain model; not a migration or final schema.

## Design principles
- PostgreSQL is the relational source of truth.
- Family is a primary access boundary, but individual records may have narrower visibility.
- Use stable identifiers, foreign keys, constraints and explicit ownership.
- Store UTC timestamps and preserve user timezone preferences for scheduling.
- Large binary media belongs in private object storage; database stores metadata and object references.
- Minimise collected data and define retention/deletion.
- RLS is defence in depth, not a substitute for server-side authorisation.

## Logical entities
### Identity and family
- users/profiles
- families
- family_memberships
- invitations
- roles/permissions
- consent_records

### Communication
- conversations
- conversation_members
- messages
- voice_assets
- transcripts
- translation_versions
- notification_preferences

### Commitments and calendar
- commitments
- commitment_events
- reminders
- recurring_schedule_rules
- family_events
- calendar_items

### Memory and StoryWorld
- memories
- memory_assets
- memory_contributors
- memory_permissions
- stories
- story_scenes
- story_media_assets
- generation_jobs

### Safety and documents
- safety_analyses
- safety_evidence
- trusted_contact_shares
- documents
- document_versions
- extraction_jobs
- extracted_fields
- document_questions

### Platform and governance
- audit_events
- background_jobs (or provider-specific job metadata)
- privacy_export_requests
- deletion_requests
- provider_usage_records with minimised metadata

## Required relationships and constraints
- A membership ties a user to a family and role; membership status is explicit.
- Every family-owned record carries family scope and owner/contributor metadata.
- Every share has a target, scope, actor, timestamp and revocation path.
- Reminders reference a valid commitment/event or are explicitly standalone.
- Media metadata records owner, storage key, MIME type, size, checksum and retention state.
- Deletion requests have auditable lifecycle states.
- Idempotency keys protect duplicate message/commitment/job creation where needed.

## Access control
Test family A versus family B isolation, role restrictions, revoked membership, private memory access, child/guardian restrictions and signed-object access. Never rely only on frontend filtering.

## Migration ownership
Nikhil owns database schema and migration review. The team must choose one canonical migration directory before creating migrations. Do not maintain duplicate migration histories in both `database/migrations` and `supabase/migrations`.

## Open questions
- Exact family roles and permission matrix.
- Whether one user can belong to multiple families.
- Message retention and original audio retention defaults.
- Guardian/child data model and consent rules.
- Vector index strategy and per-family filtering.
- Data export format and deletion propagation across object storage/backups.