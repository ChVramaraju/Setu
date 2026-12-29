# Setu API

The API is the application boundary for identity, family workflows, permissions and orchestration.

## Planned foundation
- Python 3.13
- FastAPI and Uvicorn
- Pydantic
- asyncpg / PostgreSQL
- HTTPX for outbound service calls
- Redis and ARQ for background jobs where required
- Supabase Auth/Storage/RLS where approved

Validate runtime and package compatibility before pinning dependencies.

## Suggested internal layers
- `api/v1`: versioned HTTP routers
- `core`: configuration, security, database, logging and error handling
- `domain`: business concepts and rules
- `services`: use cases and orchestration
- `schemas`: API request/response contracts
- `models`: persistence models
- `repositories`: data access
- `middleware`: request lifecycle concerns
- `workers`: background task entry points

## API domains
Identity, families, family members, conversations, voice sessions, messages, memories, commitments, pre-call briefings, safety analysis, documents, StoryWorld, activities, calendar, notifications and privacy.

## Security requirements
Every family-scoped query must enforce membership and role permissions. Treat uploaded content and model output as untrusted. Keep provider credentials server-side. Document retention and deletion behaviour.

## Expected checks
Pytest, Ruff, Mypy, API contract tests and integration tests.
