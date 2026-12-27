# Setu Backend & Database Implementation Status

**Last Updated:** 2026-12-27  
**Supabase Project:** `setu-dev` (`zehysvtsqcsfaimjdiqk`, `ap-south-1`, PostgreSQL `17.12.0.012`, Free Plan)  
**Google Cloud OAuth Project:** `setu-dev-519011` (`Setu Dev Web`, minimal default scopes `openid`/`email`/`profile`)

---

## 1. Branch & PR Ownership Map

| Workstream | Branch | Location | Status |
| :--- | :--- | :--- | :--- |
| Frontend (Stage 0–3, `/demo`, Visual Transformation) | `sanjit/frontend` | PR #20 (`OPEN`, `6703d16`) | Untouched, awaiting owner review |
| Auth Follow-up Fixes | `sanjit/auth-integration` | `.tmp/worktrees/auth-fix` | Verified (`typecheck`, `lint`, `29/29` Vitest, `build`, live Google OAuth E2E!) |
| Database Schema, Migrations & RLS | `nikhil/database` | `.tmp/worktrees/db` | 3 migrations applied live on `setu-dev`; RLS isolation test PASSED |
| Backend API (FastAPI `/api/v1`) | `ramaraju/backend` | `.tmp/worktrees/api` | All 7 modules, 36-table ORM, PostgREST+asyncpg gateway, tests/lint/mypy |
| AI / ML Sarvam Adapters | `sanjay/ai-ml` | `.tmp/worktrees/ai` | Validated `docs.sarvam.ai` client + mocked tests |

---

## 2. Live Verification Evidence vs. Pending Credentials

| Capability | Status | Evidence / Blocker |
| :--- | :--- | :--- |
| Supabase `setu-dev` schema (36 tables, 71 public + 3 storage policies, 4 private buckets) | **COMPLETE & LIVE VERIFIED** | Applied migrations `000001`, `000002`, `000003` cleanly |
| RLS Isolation & Integrity SQL test (`rls_isolation_test.sql`) | **COMPLETE & LIVE VERIFIED** | Returned `RLS_ISOLATION_TESTS_PASSED`; rollback left `0` synthetic users |
| Google Cloud OAuth & Supabase Google Provider | **COMPLETE & LIVE VERIFIED** | `GET /auth/v1/settings` returns `EXTERNAL_GOOGLE=True`; live sign-in as `chekurivramaraju@gmail.com` reached `/app` (`Good evening, vramaraju.`, `Connected session`, `42/42` HTTP 200, `0` console errors, reload persistence passed) |
| Email Auth guards & bad-creds handling | **PARTIALLY COMPLETE** | Live `400 Invalid login credentials`, open-redirect sanitization, PKCE + `?redirect_to=` fixes & `token_hash` verification implemented; live inbox email delivery/reset not yet clicked end-to-end |
| FastAPI JWT Verification (`ES256` JWKS) | **COMPLETE & LIVE VERIFIED** | Loads live `EC P-256` key (`kid: b8d1c2a9-...`) from `/.well-known/jwks.json`; rejects missing/invalid JWTs with `401` |
| FastAPI PostgREST HTTPS Gateway (`sb_publishable_...` + caller JWT) | **COMPLETE (Unit Verified)** | Zero service-role key required; enforces real PostgreSQL RLS |
| FastAPI Direct `asyncpg` + SQLAlchemy 2.0 SSL Pool | **BLOCKED BY CREDENTIALS** | `DATABASE_URL` empty in local `.env` (owner DB password is never revealed post-creation; not reset/guessed) |
| Signed Supabase Storage Upload URLs | **BLOCKED BY CREDENTIALS** | Requires server-side `SUPABASE_SERVICE_ROLE_KEY` (bucket privacy & MIME/size rules enforced) |
| Sarvam AI (`saaras:v4`, `bulbul:v4-flash`, `mayura:v1`, `sarvam-105b`) | **BLOCKED BY CREDENTIALS** | Mocked-transport unit tests pass; live smoke tests await `SARVAM_API_KEY` |
| Redis / ARQ Background Worker | **NOT STARTED (Protocol Ready)** | `JobQueuePort` returns honest `awaiting_worker` until Redis is running |
| Resend Transactional Email | **BLOCKED BY CREDENTIALS** | `EmailAdapter` returns `delivery_pending_provider` until `RESEND_API_KEY` / `EMAIL_FROM` set |
| Frontend -> FastAPI `/api/v1` full data sync | **PARTIALLY COMPLETE** | Auth routes wired live to Supabase; `/app` portal awaits `DATABASE_URL` / API URL alignment (`contracts.ts` lists `/v1/...` vs canonical `/api/v1/...`) |

---

## 3. Implemented Backend Modules (`/api/v1`)

- **A. User & Family Management** (`me.py`, `families.py`): profile, preferences, privacy, consent records (`whatsapp_notifications`, `voice_calling`, `voice_cloning` hard-locked `403 CAPABILITY_LOCKED`), export/deletion requests, trusted contacts, families (`create_family_with_admin` RPC), members, granular permissions, SHA-256-hashed invitations, activity feed.
- **B. Family Care, Commitments & Pre-Call Briefing** (`care.py`): commitments (idempotent), status transitions, reminders, events, grounded Pre-Call Briefing aggregator (real rows only), Family Fun quizzes/clues/prompts.
- **C. Universal Setu Voice Assistant** (`assistant.py`, `integrations/orchestrator.py`, `integrations/sarvam.py`): voice session persistence, single-assistant intent routing, `<untrusted_context>` prompt-injection boundary, honest local fallback, Sarvam Saaras/Bulbul/Mayura/105B adapters.
- **D. Scam Shield** (`safety.py`, `domain/safety.py`): heuristic text + URL risk tiers, calibrated non-verdict disclaimers, minimized SHA-256-hashed history, explicit trusted-contact share table.
- **E. Document Companion** (`documents.py`, `domain/documents.py`, `integrations/storage.py`): private bucket upload validation (MIME + 25 MiB + traversal-safe path), signed URL interface, local date/amount/category extraction, grounded Q&A.
- **F. Memory Vault & StoryWorld** (`vault.py`, `domain/storyworld.py`): memories (original preserved separately from translation), consent-gated stories (`consent_recorded = true`), honest 7-step job status pipeline.
- **G. Notifications & System Capabilities** (`notifications.py`): notifications listing/mark-read + secret-free `/api/v1/system/capabilities` endpoint.

---

## 4. Security Verification Summary

- Zero `service_role` keys, DB passwords, or OAuth secrets committed or logged (`core/logging.py` redacts sensitive keys, `Bearer` tokens, and key prefixes).
- Open-redirect protection verified (`sanitizeNextPath` on `/api/auth/google` and `/auth/callback`).
- `CAPABILITY_LOCKED` enforced at **both** API (`403`) and PostgreSQL `CHECK` + RLS layers.
- `stories.consent_recorded = true` enforced at **both** Pydantic (`Literal[True]`) and PostgreSQL `CHECK` layers.
- Path traversal blocked in `build_private_storage_key()`.
- Rate limiting (`SlidingWindowRateLimiter`) applied to AI/safety/briefing routes.
- All 36 `public` tables have RLS enabled (`71` public policies + `3` private storage policies) and `anon` revoked.
