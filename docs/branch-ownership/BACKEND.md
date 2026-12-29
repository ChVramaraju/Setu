# Backend Workstream — Ramaraju

**Branch:** `ramaraju/backend`  
**Owner:** Ramaraju  
**Integration target:** `develop`  
**Applications:** `apps/api`, and backend coordination for `apps/voice-service`

## Mission
Build secure, testable application APIs and domain services that power Setu's family workflows.

## Ownership
- FastAPI application, API versioning and dependency wiring.
- Authentication integration and server-side authorisation.
- Family, member, conversation, memory and commitment domain services.
- Pre-Call Briefing aggregation and permission-aware context retrieval.
- Scam Shield orchestration endpoints and safe-result handling.
- Document and StoryWorld workflow APIs.
- Notification and reminder orchestration interfaces.
- Provider adapters and server-side secrets configuration in coordination with Sanjay.
- API integration tests, observability, rate limits and error handling.

## Required practices
- Keep routers thin; place business logic in domain/services layers.
- Validate inputs and outputs with Pydantic and shared contracts where practical.
- Enforce authorisation on every resource access.
- Use async I/O consistently and avoid blocking the event loop.
- Never log secrets, OTPs, passwords, full sensitive documents or unnecessary personal data.
- Use idempotency for retryable operations and durable background work for long tasks.
- Clearly distinguish simulated, pending, failed and completed operations.

## Coordination contracts
Agree API schemas with Sanjith, persistence semantics and migrations with Nikhil, and model request/response contracts with Sanjay before parallel integration.

## Pull request checklist
- [ ] Tests cover success, validation, permission denial and provider failure.
- [ ] Database access goes through agreed repositories/services.
- [ ] No secrets or sensitive sample data are committed.
- [ ] API contract changes are documented.
- [ ] PR targets `develop`, not `main`.
