# Database Workstream — Nikhil

**Branch:** `nikhil/database`  
**Owner:** Nikhil  
**Integration target:** `develop`  
**Areas:** `database`, `supabase`, shared persistence contracts

## Mission
Design and maintain secure, consistent data structures and access policies for Setu's family-oriented information.

## Ownership
- PostgreSQL schema and entity relationships.
- Supabase migrations and platform configuration.
- Row Level Security policies and permission tests.
- Family membership, roles and invitations data.
- Conversations, messages and voice metadata.
- Commitments, reminders, events and notifications.
- Memories, recordings, documents and StoryWorld metadata.
- Audit events, consent records and retention/deletion workflows.
- Seed fixtures and database test support.

## Required practices
- Migrations are versioned, reviewed and reversible where practical.
- Never edit production data manually as a substitute for a migration.
- Family data is private by default and access is least-privilege.
- Test RLS for allowed and denied family-member scenarios.
- Store object files in controlled storage; keep only necessary metadata in relational tables.
- Define retention, deletion and export semantics with the product/backend owners.
- Do not commit real family data or secrets.

## Coordination contracts
Agree persistence semantics and migration timing with Ramaraju, frontend data needs with Sanjith and AI artefact metadata with Sanjay.

## Pull request checklist
- [ ] Migration and rollback notes are included.
- [ ] RLS and permission tests cover positive and negative cases.
- [ ] Foreign keys, indexes and constraints are justified.
- [ ] No sensitive sample data or credentials are committed.
- [ ] PR targets `develop`, not `main`.
