# Backend Architecture

The FastAPI backend lives in `apps/api` (`setu-api`, Python `3.13`). It acts as the authoritative application boundary for JWT verification, rate limiting, business logic, `DataGateway` persistence, private Storage operations, Sarvam AI orchestration, and Redis job dispatch.

## Module Layout

```text
apps/api/
├── Dockerfile                    # python:3.13-slim + uv pip install --system .
├── pyproject.toml                # Dependencies, ruff, mypy, pytest config
├── railway.json                  # API service config (uvicorn, /health/live)
├── railway.worker.json           # Worker config (python -m app.worker)
├── app/
│   ├── main.py                   # App factory, CORS, X-Request-ID, /health/live, /health/ready
│   ├── worker.py                 # Redis queue consumer (document, story, narration jobs)
│   ├── core/                     # config.py, auth.py, db.py, errors.py, logging.py, rate_limit.py
│   ├── api/v1/                   # 9 routers mounting 111 /api/v1 endpoints
│   │   ├── router.py
│   │   ├── me.py                 # Profile, consents, privacy, export/deletion, invites, contacts
│   │   ├── families.py           # Families, members, RBAC, invites, messages, activity
│   │   ├── care.py               # Commitments, reminders, events, briefing, fun activities
│   │   ├── assistant.py          # Chat, chat/stream, voice sessions, STT, TTS, tts/stream, translate
│   │   ├── vault.py              # Memories, memory audio, StoryWorld stories/jobs/narration
│   │   ├── safety.py             # Scam Shield analyze, history, delete, trusted share
│   │   ├── documents.py          # Uploads, extract-file, Vision OCR, compare, ask, download-url
│   │   ├── notifications.py      # Notifications, read state, system capabilities, health-detail
│   │   └── extended.py           # Relationships, conversations, voice assets, transcripts, scenes, audit
│   ├── domain/                   # briefing.py, documents.py, fun.py, safety.py, storyworld.py
│   ├── integrations/             # sarvam.py, orchestrator.py, language.py, storage.py, jobs.py, email.py
│   ├── models/entities.py        # 36 SQLAlchemy 2.0 ORM table mappings
│   ├── repositories/             # data_gateway.py, supabase_rest.py, base.py
│   ├── schemas/contracts.py      # Pydantic request/response contracts
│   └── services/audit.py         # audit_events & provider_usage_records recording
└── tests/                        # 71 pytest unit/contract/integration tests
```

## Middleware & Error Contract

- **CORS (`main.py`):** Explicitly allows `settings.cors_origin_list` (`https://setu-flame.vercel.app` + local dev in production), `allow_credentials=True`, methods `GET/POST/PUT/PATCH/DELETE/OPTIONS`, headers `Authorization/Content-Type/X-Request-ID/Idempotency-Key`. No wildcard origins.
- **Request Tracing:** Every request receives/echoes `X-Request-ID` and logs method, path, status, `durationMs`, and `requestId` — never bodies, tokens, OTPs, or document text.
- **Structured Errors (`core/errors.py`):** Returns `{code, message, status, retryable, requestId}`.
- **Rate Limiting (`core/rate_limit.py`):** In-memory per-user limiter (`120/min` default, `25/min` AI routes). *Note:* single-replica scoped; upgrade to Redis-backed limits if horizontally scaled.

## Dual-Mode `DataGateway`

`app/repositories/data_gateway.py` provides one unified CRUD surface over two RLS-safe transports:

1. **Direct PostgreSQL (`DATABASE_URL` set):** `asyncpg` pool / SQLAlchemy 2.0 executes inside `SET LOCAL ROLE authenticated` + `set_config('request.jwt.claims', ...)`.
2. **Supabase PostgREST (`SUPABASE_URL` + `SUPABASE_ANON_KEY` set — active in production):** Forwards the caller's verified JWT via shared keep-alive HTTPX client (`supabase_rest.py`). `DATABASE_URL` is intentionally unset on Railway.

## Complete Endpoint Summary (`111` `/api/v1` + `2` Health = `113` Routes)

| Domain / Router | Count | Endpoints |
| --- | :-: | --- |
| **Health (`main.py`)** | `2` | `GET /health/live`, `GET /health/ready` |
| **Assistant (`assistant.py`)** | `8` | `POST /assistant/chat`, `/chat/stream`, `/stt`, `/tts`, `/tts/stream`, `/translate`; `POST /voice/sessions`, `PATCH /voice/sessions/{session_id}` |
| **Me & Privacy (`me.py`)** | `14` | `GET/PATCH /me/profile`, `/me/privacy`; `GET /me/consents`, `PATCH /me/consents/{purpose}`; `GET /me/invitations`, `POST /me/invitations/{id}/{accept,decline}`; `POST /me/{export-requests,deletion-requests}`; `GET/POST /me/trusted-contacts`, `DELETE /me/trusted-contacts/{id}` |
| **Families (`families.py`)** | `14` | `GET/POST /families`, `PATCH /families/{id}`; `GET /members`, `DELETE /members/{id}`, `PATCH /members/{id}/permissions`; `GET/POST /invitations`, `PATCH /invitations/{id}`, `POST /invitations/{id}/resend`, `POST /invitations/accept`; `GET/POST /messages`; `GET /activity` |
| **Care & Fun (`care.py`)** | `14` | `GET/POST/PATCH/DELETE /families/{id}/commitments*` (incl. `/status`); `GET/POST/DELETE /reminders*`, `POST /reminders/{id}/deliver`; `GET/POST/DELETE /events*`; `GET /briefing`; `GET /fun/activities` |
| **Documents (`documents.py`)** | `10` | `GET /documents`, `POST /uploads`, `POST /extract-file`, `POST /compare`, `GET /{id}/download-url`, `POST /{id}/ocr-job`, `DELETE /{id}`, `GET /{id}/extraction`, `POST /{id}/extract-local`, `POST /{id}/ask` |
| **Vault & StoryWorld (`vault.py`)** | `15` | `GET/POST/PATCH/DELETE /families/{id}/memories*`, `POST /memories/{id}/audio`, `GET /memories/{id}/audio-url`; `GET/POST/PATCH/DELETE /families/{id}/stories*`, `POST /stories/{id}/process`, `GET /stories/{id}/jobs`, `GET /stories/{id}/narration-audio`, `POST /stories/{id}/jobs/{step_key}/retry`, `POST /families/{id}/storage/cleanup-retry` |
| **Scam Shield (`safety.py`)** | `4` | `POST /safety/analyze`, `GET /safety/history`, `DELETE /safety/analyses/{id}`, `POST /safety/analyses/{id}/share` |
| **Notifications & System (`notifications.py`)** | `5` | `GET /notifications`, `PATCH /notifications/{id}/read`, `PATCH /notifications/read-all`, `GET /system/capabilities`, `GET /system/health-detail` |
| **Extended 36-Table APIs (`extended.py`)** | `27` | `/relationships`, `/conversations*` (members/messages), `/voice/assets*` (transcripts), `/translations`, `/commitments/{id}/events`, `/memories/{id}/assets`, `/stories/{id}/scenes*`, `/documents/{id}/{jobs,questions}`, `/audit/events`, `/me/provider-usage` |

All routes under `/api/v1` require a valid Bearer JWT **except** `GET /api/v1/system/capabilities`.
