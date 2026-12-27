# Setu Backend & Database Implementation Status

**Last Updated:** 2026-12-27 (Phase 2)  
**Supabase Project:** `setu-dev` (`zehysvtsqcsfaimjdiqk`, `ap-south-1`, PostgreSQL `17.12.0.012`, Free Plan)  
**Google Cloud OAuth Project:** `setu-dev-519011` (`Setu Dev Web`, minimal default scopes `openid`/`email`/`profile`)

---

## 1. Branch & PR Ownership Map

| Workstream | Branch | Pull Request | Head Status |
| :--- | :--- | :--- | :--- |
| Frontend (Stage 0–3, `/demo`, Visual Transformation) | `sanjit/frontend` | [PR #20](https://github.com/ChVramaraju/Setu/pull/20) (`6703d16` → `develop`) | `OPEN`, `MERGEABLE`, preserved untouched |
| Database Schema, Migrations & RLS | `nikhil/database` | [PR #21](https://github.com/ChVramaraju/Setu/pull/21) (→ `develop`) | Migrations `000001–000003` live; `000004` fixed & verified column-for-column, awaiting live apply |
| Backend API (FastAPI `/api/v1`) | `ramaraju/backend` | [PR #22](https://github.com/ChVramaraju/Setu/pull/22) (→ `develop`) | **36/36 tables** covered; `ruff`, `mypy` (45 files), `28/28` pytest green |
| AI / ML Sarvam Adapters | `sanjay/ai-ml` | [PR #23](https://github.com/ChVramaraju/Setu/pull/23) (`a6fb2c5` → `develop`) | `Retry-After` backoff, `max_tokens`, empty-audio guard; `7/7` mocked tests |
| Auth, BFF Proxy & Portal Sync | `sanjit/auth-integration` | [PR #24](https://github.com/ChVramaraju/Setu/pull/24) (→ `sanjit/frontend`) | Stacked on PR #20; BFF proxy + `portal-sync.ts` + write-through `portal-store.ts`; `typecheck`/`lint`/`34/34` Vitest/`build` green |

---

## 2. Honest Phase 2 Status Matrix

| Capability | Classification | Evidence / Exact Blocker |
| :--- | :--- | :--- |
| Migrations `000001–000003` (`36` tables, `71+3` policies, `4` private buckets) | **Live-verified** | Applied cleanly to `setu-dev`; initial `rls_isolation_test.sql` returned `RLS_ISOLATION_TESTS_PASSED` |
| Google OAuth (`setu-dev-519011` → `setu-dev`) | **Live-verified** | `EXTERNAL_GOOGLE=True`; real sign-in reached `/app` as `vramaraju` (`42/42` HTTP `200`, `0` console errors, reload persistence passed) |
| FastAPI `/health/live`, `/health/ready`, `/api/v1/system/capabilities` | **Live-verified** | Live server on `http://127.0.0.1:8000` (`status: ready`, `authConfigured: true`, `postgrestConfigured: true`, `ES256/RS256-JWKS`) |
| Next.js BFF proxy `/api/v1/[...path]` + Sarvam route auth gates | **Live-verified (unauth & capabilities proxy)** | Live HTTP checks on `http://localhost:3000` → `http://127.0.0.1:8000` (see Phase 2 verification output) |
| Backend coverage for all **36/36** schema tables (incl. 13 newly added: `family_relationships`, `conversations`, `conversation_members`, `voice_assets`, `transcripts`, `translation_versions`, `commitment_events`, `memory_assets`, `story_scenes`, `document_extraction_jobs`, `document_questions`, `audit_events`, `provider_usage_records`) | **Implemented & unit-tested** | `extended.py`, `services/audit.py`, `care.py`, `families.py`, `documents.py`, `vault.py`, `assistant.py`; `ruff` clean, `mypy` `0` issues (45 files), `28/28` pytest passed |
| Production `/app/*` portal hydration & write-through mutations (`portal-sync.ts` + `PortalShell.tsx` + `portal-store.ts`) | **Integrated & unit/build-verified** | Maps snake_case ↔ camelCase, disables `localStorage` mirroring when `remoteSyncActive=true`, shows honest Loading/Error/Retry banner; `/demo` stays 100% isolated in `setu_demo_state_v1` |
| SQL enum alignment fixes (`messages.kind`, `messages.sender_role='user'` + `family_channel` `conversation_id`, `family_events.category`, `reminders.category`, `voice_sessions.state`) | **Implemented & unit-tested** | Verified 1:1 against `20261227000001_initial_schema.sql`; regression-tested in `test_extended_modules.py` |
| Migrations `000001–000006` (`36/36` RLS tables, `83` public + `3` storage policies, `4` private buckets, `7` new trigger rows, `4` new hardening functions + `5` conversation RLS helpers + `3` safety RLS helpers) | **Live-verified** | All 6 migrations applied cleanly on `setu-dev` (`Success. No rows returned`); expanded `rls_isolation_test.sql` caught & fixed two real `42P17` cycles (`000005` conversations/members/messages, `000006` safety/shares) and returned **`RLS_ISOLATION_TESTS_PASSED`** (clean rollback: `auth_users=1`, `0` synthetic rows) |
| `/demo` production-data isolation | **Live-verified** | Chrome Tab 22 rendered `SETU DEMO EXPERIENCE` + `The Raju Family` (`6` members), `0` console errors, `54/54` HTTP `200`, `0` `/api/*` calls |
| Authenticated 10-workspace E2E write→reload persistence | **Paused at Google account chooser** | Chrome Tab 13 redirected cleanly from `/login?next=%2Fapp` to `accounts.google.com/v3/signin/accountchooser`; awaits owner selecting their Google account |
| Direct `asyncpg` + SQLAlchemy 2.0 SSL pool | **Blocked by credentials** | `DATABASE_URL` empty in local `.env` (owner DB password never guessed/reset). PostgREST HTTPS gateway with caller ES256 JWT active instead |
| Live Sarvam AI (`saaras:v4`, `bulbul:v4-flash`, `mayura:v1`, `sarvam-105b`) | **Blocked by credentials** | `SARVAM_API_KEY` empty locally; mocked contract tests pass (`7/7` on PR #23, `28/28` on PR #22) |
| Signed Supabase Storage upload URLs | **Blocked by credentials** | `SUPABASE_SERVICE_ROLE_KEY` not configured locally |
| Redis / ARQ workers & Resend transactional email | **Blocked by credentials / service** | `REDIS_URL` (`6379` closed) and `RESEND_API_KEY` unset locally |
| Authenticated browser E2E write/reload persistence across all 10 workspaces | **Pending live Supabase session** | Requires signed-in Google session + Migration `000004` applied on `setu-dev` |
| Canonical single Sarvam adapter consolidation | **Planned on `develop` integration** | `agents/sarvam/client.py`, `apps/api/app/integrations/sarvam.py`, and Next.js `/api/assistant/{chat,tts}` will converge cleanly after PRs #22/#23/#24 merge into `develop` |

---

## 3. Permanent Git and Release Policy (Mandatory)

1. **NEVER** push code directly into `main`.
2. **NEVER** commit directly to `main`.
3. **NEVER** merge individual feature or workstream branches directly into `main`.
4. Every workstream pushes only to its ownership branch: `sanjit/frontend`, `ramaraju/backend`, `nikhil/database`, or `sanjay/ai-ml` (or explicitly reviewed stacked branch such as `sanjit/auth-integration` → `sanjit/frontend`).
5. Workstream PRs target `develop`. `develop` is the **only** integration branch and release candidate.
6. Preserve PRs **#20, #21, #22, #23, and #24** — merge order: **PR #24 → PR #20 → `develop`** (or retarget PR #24 if PR #20 merges first), alongside PR #21, PR #22, and PR #23 into `develop`.
7. Verify the complete integrated application in `develop` before opening **exactly one** final release PR (`develop` → `main`) for explicit project owner approval.
