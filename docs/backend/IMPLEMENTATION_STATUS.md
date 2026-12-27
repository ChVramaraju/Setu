# Setu Backend & Database Implementation Status

**Last Updated:** 2026-12-27 (Live E2E Verified)  
**Supabase Project:** `setu-dev` (`zehysvtsqcsfaimjdiqk`, `ap-south-1`, PostgreSQL `17.12.0.012`, Free Plan)  
**Google Cloud OAuth Project:** `setu-dev-519011` (`Setu Dev Web`, minimal default scopes `openid`/`email`/`profile`)

---

## 1. Branch & PR Ownership Map (All Open, None Merged)

| Workstream | Branch | Pull Request | Status |
| :--- | :--- | :--- | :--- |
| Frontend (Stage 0–3, `/demo`, Visual Transformation) | `sanjit/frontend` | [PR #20](https://github.com/ChVramaraju/Setu/pull/20) (`6703d16` → `develop`) | `OPEN`, `MERGEABLE`, preserved untouched |
| Database Schema, Migrations & RLS (`000001–000006`) | `nikhil/database` | [PR #21](https://github.com/ChVramaraju/Setu/pull/21) (`8569ef7` → `develop`) | `OPEN`, `MERGEABLE`, live-verified (`RLS_ISOLATION_TESTS_PASSED`) |
| Backend API (FastAPI `/api/v1`, **36/36 tables**) | `ramaraju/backend` | [PR #22](https://github.com/ChVramaraju/Setu/pull/22) (→ `develop`) | `OPEN`, `MERGEABLE`, live E2E + `ruff`/`mypy`/`28/28` pytest green |
| AI / ML Sarvam Adapters | `sanjay/ai-ml` | [PR #23](https://github.com/ChVramaraju/Setu/pull/23) (`a6fb2c5` → `develop`) | `OPEN`, `MERGEABLE`, `7/7` mocked contract tests |
| Auth, BFF Proxy, Portal Sync & Live Polish Fixes | `sanjit/auth-integration` | [PR #24](https://github.com/ChVramaraju/Setu/pull/24) (→ `sanjit/frontend`) | `OPEN`, `MERGEABLE`, stacked on PR #20; live 10-workspace E2E verified |

---

## 2. Live Verification Evidence (2026-12-27)

### A. Live Database Verified (`setu-dev`, PostgreSQL 17)
- Migrations `000001–000006` applied cleanly (`Success. No rows returned`): `public_tables=36`, `rls_enabled_tables=36`, `public_policies=83`, `storage_policies=3`, `4` private buckets, `7` new trigger rows, `4` new hardening functions, `5` conversation RLS helpers (`000005`), `3` safety RLS helpers (`000006`).
- Expanded `supabase/tests/rls_isolation_test.sql` caught and fixed two real `42P17` recursion cycles, then returned **`RLS_ISOLATION_TESTS_PASSED`** with clean `ROLLBACK;` (`auth_users=1`, `0` synthetic rows survived).
- **Live E2E row counts verified directly in Supabase `setu-dev` SQL Editor after browser walkthrough:**
  - `families=1`, `family_memberships=1`, `family_invitations=1`, `conversations=1`, `messages=1`
  - `commitments=1`, `commitment_events=2` (create + complete), `family_events=1`, `memories=1`, `stories=1`
  - `safety_analyses=1`, `trusted_contacts=1`, `audit_events=1`
  - **`raw_otp_leaked=0`** (`WHERE submitted_excerpt LIKE '%482910%'`)
  - `story_processing_jobs=0` during initial run → **root cause fixed** in `vault.py` (PostgREST `UPSERT` required `UPDATE` policy; switched initial brand-new story job inserts to plain `INSERT` + warning log instead of silent `break`).

### B. Live Authenticated E2E Verified (`localhost:3000` BFF → `127.0.0.1:8000` FastAPI → `setu-dev` PostgREST)
- **Auth Lifecycle (`5/5 PASS`):**
  - Pre-logout `GET /api/auth/session` → `authenticated: true` (`chekurivramaraju@gmail.com`).
  - Clicked `Sign out` on `/app/you` → redirected to `/login`.
  - Direct visit to `/app` after logout → `307 /login?next=%2Fapp`.
  - Post-logout `GET /api/auth/session` → `authenticated: false`.
  - Unauthenticated `/api/v1/families`, `/api/v1/conversations`, `/api/v1/audit/events`, `/api/v1/me/provider-usage`, `/api/assistant/chat`, `/api/assistant/tts` → `401 AUTH_REQUIRED`.
- **All 10 Production Workspaces (`0` console errors, `0` failed API writes):**
  1. **Home (`/app`):** Verified identity (`vramaraju chekuri`, `Connected session`), `54/54` HTTP `200`, `8/8` bootstrap `/api/v1/*` calls `200 OK`.
  2. **Family (`/app/family`):** `POST /families` (`201`), `POST /invitations` (`201`, `E2E Guest`, `token_hash` excluded), `POST /messages` (`201`, `E2E hello family`), survived server restart + reloads. *(Fixed post-reload `senderName` resolution from `members`.)*
  3. **Care (`/app/care`):** `POST /commitments` (`201`), `PATCH /commitments/{id}/status` (`200`, moved to `History` as `completed`, `2` `commitment_events`), `POST /events` (`201`, `E2E Sunday Call`), `POST /me/trusted-contacts` (`201`, `E2E Contact`), all persisted across reload.
  4. **Memories (`/app/memories`):** `POST /memories` (`201`, `E2E Grandma Recipe`), `PATCH /memories/{id}` (`200`, favorite persisted across reload).
  5. **Briefing (`/app/briefing`):** Strictly grounded real `E2E Sunday Call` event; completed commitment excluded; zero sample leakage.
  6. **StoryWorld (`/app/storyworld`):** `POST /stories` (`201`, consent checked), `PATCH /stories/{id}` (`200`, `Storyboard approved` persisted across reload). *(Fixed honest text-only step labels in `portal-sync.ts` and `story_processing_jobs` insert in `vault.py`.)*
  7. **Safety / Scam Shield (`/app/safety`):** `POST /safety/analyze` (`200`, `HIGH RISK · local-heuristic`, non-verdict language); reload shows `"Stored minimized safety check"` (`raw_otp_leaked=0`).
  8. **Documents (`/app/documents`):** Real empty load from `/api/v1/documents`, honest `local-extraction` OCR notice, `0` console errors.
  9. **Fun (`/app/fun`):** Clean render, tabs/language switchers present, `0` console errors.
  10. **You (`/app/you`):** Verified Supabase identity, `WhatsApp`/`Voice Calling`/`Voice Cloning` all **`Locked Off`**, `Larger text mode` `PATCH /me/profile` (`200` ON → reload persisted → `200` OFF). *(Fixed stale `"Synced via backend later"` badge & wired unlocked consent toggles to `PATCH /api/v1/me/consents/{purpose}`.)*
- **Live `/demo` Isolation:** Rendered `SETU DEMO EXPERIENCE` (`The Raju Family`, `6` members), `0` console errors, `0` `/api/*` calls, and `0` leakage of any E2E production record.
- **Cold-load Fallback Fix:** Authenticated production sessions (`!demoMode && auth.authenticated`) now skip stale `localStorage` preview hydration so `Sample Family Circle (Local Preview)` can never flash on a real account during a transient reload abort.

---

## 3. Unit-Tested Only / Mocked / Remaining Credential Blockers

| Area | Status | Notes |
| :--- | :--- | :--- |
| `ramaraju/backend` (36 tables, authz, PostgREST parity, enums) | **Unit-tested & live-verified** | `ruff` clean, `mypy` `0` issues, `28/28` pytest passed |
| `sanjay/ai-ml` (`saaras:v4`, `bulbul:v4-flash`, `mayura:v1`, `sarvam-105b`) | **Mocked / unit-tested only** | `ruff` clean, `7/7` mocked-transport tests passed; live calls await `SARVAM_API_KEY` |
| Direct `asyncpg` + SQLAlchemy 2.0 SSL pool | **Blocked by credentials** | `DATABASE_URL` empty in local `.env` (owner DB password never guessed/reset); PostgREST HTTPS gateway w/ caller ES256 JWT active |
| Live Sarvam AI (STT/TTS/Translate/LLM/Vision) | **Blocked by credentials** | `SARVAM_API_KEY` empty locally; honest local fallbacks active |
| Signed Supabase Storage upload URLs | **Blocked by credentials** | `SUPABASE_SERVICE_ROLE_KEY` not configured locally |
| Redis / ARQ workers & Resend transactional email | **Blocked by credentials / service** | `REDIS_URL` (`6379` closed) and `RESEND_API_KEY` unset locally |
| Live email inbox signup/verification/reset link click | **Not yet live-verified** | Routes/PKCE/`token_hash` implemented; real inbox click pending |
| `sole-admin delete` & `updated_at` trigger runtime assertions | **Catalog-verified** | Present in live `setu-dev` catalog; dedicated SQL test blocks optional follow-up |
| Canonical single Sarvam adapter consolidation | **Planned on `develop` integration** | Converge `agents/sarvam/client.py`, `apps/api/app/integrations/sarvam.py`, and Next.js `/api/assistant/{chat,tts}` after PRs #22/#23/#24 merge into `develop` |

---

## 4. Permanent Git and Release Policy

1. **NEVER** push/commit directly to `main` or merge feature branches directly into `main`.
2. Preserve PRs **#20, #21, #22, #23, and #24** — merge order: **PR #24 → PR #20 → `develop`** (or retarget #24 if #20 lands first), alongside PR #21, PR #22, and PR #23 into `develop`.
3. `develop` is the **only** integration branch and release candidate once fully verified. Open **exactly one** final release PR (`develop` → `main`) only when ready for owner approval.
