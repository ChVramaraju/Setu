# Setu Database

This directory is the canonical home for application database design assets and migration documentation. Supabase-specific project configuration remains under `supabase/`.

## Planned domain areas
- Identity references and family groups/memberships.
- Conversations, messages and voice-session metadata.
- Memories, recordings and memory permissions.
- Commitments, reminders, events and task status.
- Safety analysis records and user-approved incident sharing.
- Documents, extracted metadata and processing status.
- StoryWorld stories, scenes and generated media metadata.
- Activities, calendar entries and notifications.
- Consent, audit, export and deletion requests.

## Design requirements
- PostgreSQL as the relational source of truth.
- Explicit tenant/family ownership and role-aware access.
- Row Level Security where Supabase is used.
- Foreign keys, constraints and indexes for integrity and query performance.
- UTC timestamps with clear user timezone handling.
- Separate object storage for large audio, image, PDF and video assets.
- Data minimisation, retention and deletion support.

## Migration policy
Every schema change must be a reviewed migration. Include test coverage for access policies and document any data backfill. Avoid duplicate canonical migration systems; the final architecture document will define the authoritative migration location.
