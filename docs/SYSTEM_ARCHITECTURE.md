# Setu System Architecture

**Architecture style:** Monorepo with a modular application API and separately isolated runtime services where justified.  
**Reference:** NaviSuRe repository conventions.

## 1. Logical components
- Web application: accessible family-facing experience.
- API: identity, authorisation, family domain workflows and orchestration boundary.
- Voice service: real-time audio session lifecycle and streaming coordination.
- ML worker: asynchronous model and media tasks.
- Agents: central assistant orchestration and bounded specialist workflows.
- Database: PostgreSQL relational source of truth.
- Object storage: private audio, document, image and generated media assets.
- Redis/ARQ: background task execution where selected.
- Provider adapters: server-side integrations with Sarvam and other approved providers.

## 2. Monorepo conventions
The intended top-level structure follows NaviSuRe:
- `apps/web`
- `apps/api`
- `apps/ml-worker`
- `apps/voice-service`
- `agents/`
- `automation/`
- `database/`
- `document-intelligence/`
- `infrastructure/`
- `ml/`
- `packages/api-client`
- `packages/design-tokens`
- `packages/shared-config`
- `packages/shared-schemas`
- `packages/shared-types`
- `supabase/`
- `tests/`
- `docs/`

This document defines logical placement; the exact physical tree is finalised in the architecture stage before scaffolding.

## 3. Service boundaries
### Web
Renders UI, collects explicit user input/permissions and calls authenticated APIs. It must not contain provider secrets or enforce security by UI hiding alone.

### API
Authenticates requests, authorises family/item access, validates contracts, coordinates domain services and exposes status for asynchronous work.

### Voice service
Owns authenticated real-time session state, audio transport, transcript events and disconnect/cancellation. It does not bypass API permissions.

### ML worker
Runs durable, retryable tasks such as document processing, transcription post-processing, embeddings and StoryWorld preparation. Interactive streaming stays in the voice service.

### Agents
One orchestrator routes to bounded workflows. Use deterministic code for straightforward operations. Agents never receive unrestricted database or external-action access.

## 4. High-level data flows
- Voice: client permission → authenticated session → audio stream → speech recognition → intent/workflow → validated response → speech synthesis → client playback/transcript.
- Family message: authenticated client → API authorisation → message persistence → notification job → recipient feed.
- Commitment: user content → candidate extraction → user confirmation → database write → scheduled reminder job.
- Document: private upload → validation/storage → queued extraction → OCR/structured extraction → grounded Q&A → permission-checked display.
- StoryWorld: original audio → transcript review → translation/scene plan → user approval → visual/media assembly → private story library.
- Scam Shield: user-submitted content → safe parsing → signal extraction → calibrated explanation → optional user-approved trusted-contact share.

## 5. Shared packages
- api-client: typed client and transport conventions.
- shared-schemas: canonical cross-boundary validation contracts.
- shared-types: shared domain/event types.
- design-tokens: semantic design tokens.
- shared-config: lint, TypeScript and tooling configuration.

Avoid maintaining duplicate definitions by hand. Select a canonical source for generated API types during implementation.

## 6. Data and security boundaries
- Family and item-level ownership must be checked server-side.
- Use RLS as defence in depth where supported.
- Object storage is private by default.
- Signed URLs are short-lived and issued after authorisation.
- AI retrieval must apply the same permissions as direct record access.
- External provider calls use server-side credentials.
- Background jobs carry opaque identifiers, not sensitive payloads where avoidable.

## 7. Reliability
- Provider timeouts, bounded retries and circuit-breaker strategy where needed.
- Idempotency for operations that may be retried.
- Durable job status and dead-letter/recovery process.
- Request correlation IDs and structured, privacy-safe logs.
- Graceful degradation to text or manual workflows when voice/provider services fail.

## 8. Unresolved architecture decisions
- Canonical migration location: `database/migrations` or `supabase/migrations`.
- Whether voice service requires a separate deployable process for the first release.
- Exact real-time transport and provider streaming compatibility.
- Object storage provider and retention configuration.
- Whether Redis/ARQ and n8n are both needed in the first release.
- API schema generation strategy for TypeScript clients.

Resolve these through decision records before implementation.