# Setu API and Event Contracts

This document defines contract principles and domains. Exact paths, schemas and generated types are authored during implementation and must be versioned.

## Contract principles
- REST API version prefix: `/api/v1` unless an approved ADR changes it.
- JSON request/response bodies use consistent naming and timestamps.
- Pydantic validates server inputs/outputs; shared schemas/types prevent drift.
- Errors use a consistent envelope with machine-readable code, safe message and request ID.
- Pagination, filtering and sorting conventions are consistent.
- Authenticated identity is derived from verified credentials, never trusted from a client-supplied user ID.
- Family and item ownership are checked on every request.
- Breaking changes require coordinated frontend/backend PRs and a migration plan.

## Domain groups
- Identity and sessions.
- Families, memberships, invitations and roles.
- Conversations, messages and voice sessions.
- Memories, recordings and collections.
- Commitments, reminders, events and calendar.
- Pre-call briefings.
- Safety analysis and trusted-contact sharing.
- Documents, extraction jobs and grounded Q&A.
- StoryWorld projects, scenes and media assets.
- Activities and game sessions.
- Notifications, consent, privacy export and deletion requests.

## Asynchronous operation pattern
Long-running operations return an operation/job identifier and a state such as queued, processing, succeeded, failed or cancelled. The client can poll or subscribe to updates. Do not return fake success before work completes.

## Event conventions
Events should include event ID, event type, schema version, occurred-at timestamp, actor reference, family scope where applicable, and a minimal payload. Events must not expose secrets or unnecessary personal data.

Candidate events: message.created, commitment.proposed, commitment.confirmed, reminder.due, document.processing, document.ready, story.processing, story.ready, voice.session.started, voice.transcript.partial, voice.session.ended.

## Contract ownership
- Frontend owner: consumes and proposes UI-facing contract requirements.
- Backend owner: API contract implementation and compatibility.
- Database owner: persistence semantics and migration contract.
- AI/ML owner: provider-neutral model input/output schemas and event metadata.

All cross-team contract changes are reviewed before dependent work proceeds.