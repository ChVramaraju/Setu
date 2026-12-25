# Data Lifecycle, Consent, Export and Deletion

## Data categories
- Account/profile and family membership.
- Messages, voice recordings and transcripts.
- Commitments, reminders and events.
- Memories and StoryWorld source/generated assets.
- Uploaded documents and extracted content.
- Safety analyses and trusted-contact shares.
- Consent, audit and operational metadata.

## Collection
Collect only what is needed for a user-requested feature. Explain why microphone, location, document or sharing permission is requested.

## Processing
- Show processing state for asynchronous work.
- Use authorised access for every job.
- Minimise data copied into queues, logs and provider requests.
- Record provider/model metadata without retaining unnecessary content.

## Storage and retention
Define retention per category before production. Raw audio, documents, transcripts, generated assets and backups may require different policies. Do not promise deletion from backups until the actual infrastructure supports it.

## Sharing
- Private by default.
- Explicit recipient and scope before sharing.
- Revocation path for ongoing access.
- Audit who shared what and when.

## Export
Provide an authenticated export request with status. Export should include user-accessible data and clear format/coverage notes. Temporary export files must expire.

## Deletion
- Require re-authentication or equivalent confirmation for account deletion.
- Explain impact on family-shared records and other members.
- Track request state and completion.
- Propagate deletion to relational records, object storage, derived embeddings, caches and scheduled jobs according to policy.
- Preserve only records that must be retained for a documented lawful/operational reason.
- Report exceptions honestly.

## Consent records
Record purpose, subject, actor, scope, status, timestamp and revocation. Consent must be granular and understandable. Child-related permissions require guardian-aware handling and applicable policy review.

## UI honesty
Clearly distinguish local preview, submitted request, processing, completed and failed states. Never label a local-only action as a server-side deletion or export.