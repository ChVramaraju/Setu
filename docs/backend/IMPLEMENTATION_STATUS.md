# Setu Backend, AI & Full-Stack Implementation Status

**Last Updated:** 2026-12-28 (Core Product Completion Sprint)  
**Supabase Project:** `setu-dev` (`zehysvtsqcsfaimjdiqk`, `ap-south-1`, PostgreSQL `17.12.0.012`, Free Plan)  
**Google Cloud OAuth Project:** `setu-dev-519011` (`Setu Dev Web`, minimal default scopes `openid`/`email`/`profile`)

---

## 1. Branch & PR Ownership Map (All Open, None Merged, `main`/`develop` Untouched)

| Workstream | Branch | Pull Request | Status |
| :--- | :--- | :--- | :--- |
| Frontend (Stage 0–3, `/demo`, Visual Transformation) | `sanjit/frontend` | [PR #20](https://github.com/ChVramaraju/Setu/pull/20) (`6703d16` → `develop`) | `OPEN`, `MERGEABLE`, preserved untouched |
| Database Schema, Migrations & RLS (`000001–000006`) | `nikhil/database` | [PR #21](https://github.com/ChVramaraju/Setu/pull/21) (`8569ef7` → `develop`) | `OPEN`, `MERGEABLE`, live-verified (`RLS_ISOLATION_TESTS_PASSED`) |
| Backend API (FastAPI `/api/v1`, **36/36 tables**, Supervisor, Pipelines) | `ramaraju/backend` | [PR #22](https://github.com/ChVramaraju/Setu/pull/22) (→ `develop`) | `OPEN`, `MERGEABLE`, `ruff`/`mypy` (`46+1` files)/`36/36` pytest green |
| AI / ML Sarvam Adapters (`saaras:v4`, `bulbul:v4-flash`, `mayura:v1`, `sarvam-translate:v1`, `sarvam-105b`, `doc-ai/v1`) | `sanjay/ai-ml` | [PR #23](https://github.com/ChVramaraju/Setu/pull/23) (→ `develop`) | `OPEN`, `MERGEABLE`, `ruff` clean, `10/10` mocked contract tests |
| Auth, BFF Proxy, Portal Sync & Core Sprint UI | `sanjit/auth-integration` | [PR #24](https://github.com/ChVramaraju/Setu/pull/24) (→ `sanjit/frontend`) | `OPEN`, `MERGEABLE`, `typecheck=0`, `lint=0`, `36/36` Vitest, `43`-route build |

---

## 2. Core Product Completion Sprint Summary (2026-12-28)

### Deferred by Sprint Scope (Not Explored or Implemented)
- WhatsApp, Instagram, Facebook, Gmail, Telegram, and external social/messaging integrations remain explicitly deferred and locked off.

### Upgraded & Verified Capabilities
1. **Sarvam AI Adapters (`docs.sarvam.ai` validated 2026-12-28):**
   - `saaras:v4` (`POST /speech-to-text`): optional `keyterms` (max 50), `or-IN` → `od-IN` alias normalization, empty-audio guard, latency tracking.
   - `bulbul:v4-flash` (`POST /text-to-speech`): `enable_preprocessing`, `dict_id`, `speech_sample_rate`, `output_audio_codec`, empty-audio guard.
   - `mayura:v1` & `sarvam-translate:v1` (`POST /translate`): fixed `"colloquial"` → `"modern-colloquial"` mode mapping, added safe boundary chunking for long documents.
   - `sarvam-105b` & `sarvam-105b-conversations` (`POST /v2/chat/completions`): bounded multi-turn history (`max 12`), `<untrusted_context>` prompt-injection boundary, `max_tokens`.
   - Document AI (`POST /doc-ai/v1/job/parse` via `sarvam-vision`): typed async OCR job starter.
   - Status: **Mocked/contract-tested (`10/10` AI + API unit tests)** — live HTTP smoke calls blocked until `SARVAM_API_KEY` is configured.
2. **Central AI Supervisor (`SetuSupervisor`):**
   - Routes across **6 specialists** (`general_companion`, `scam_shield`, `document_companion`, `storyworld`, `memory_commitment`, `reminder_briefing`) with multilingual regex cues (English, Hindi/Hinglish, Telugu, Tamil), bounded multi-turn history, OTP/PIN redaction before external LLM calls, confirmation-gated `proposedAction` payloads (never mutates DB silently), and separated `routing` trace metadata.
3. **Global Setu Voice Assistant (Unified via FastAPI BFF `/api/v1/assistant/*`):**
   - `sarvam-adapter.ts` & `voice-session.ts` now route chat, TTS, multipart STT (`POST /api/v1/assistant/stt`), and translation directly through `/api/v1/assistant/*` (usage logging + rate limits + supervisor + authorized family context).
   - `VoiceSessionOverlay.tsx` renders confirmation-gated **Confirm & save** / **Dismiss** action cards and clickable specialist navigation pills.
4. **StoryWorld:**
   - Added `POST /families/{id}/stories/{sid}/process` (runs optional Mayura translation + faithful storyboard drafting preserving narrator words untouched + real `story_scenes` & `story_processing_jobs` persistence) and `POST /stories/{sid}/jobs/{step_key}/retry`.
   - Enriched `GET /families/{id}/stories` with persisted `scenes` & `steps`.
   - Upgraded `StoryWorldWorkspace.tsx` with **Generate storyboard**, step **Retry**, auto-play Ken Burns motion-illustrated viewer, synchronized bilingual subtitles, and optional browser read-aloud — honestly labeled **`Motion-illustrated fallback · Not generated video`**.
   - Fresh live DB re-check of `story_processing_jobs=7` requires one fresh Google sign-in at `/login` (current session is signed out).
5. **Document Companion:**
   - Added real digital PDF/TXT/CSV text extraction (`pypdf`), deadline cue extraction, `POST /documents/extract-file`, `POST /documents/compare`, `GET /documents/{id}/download-url`, `POST /documents/{id}/ocr-job` (honestly `501` without `SARVAM_API_KEY` + storage key), and optional `sarvam-105b` Q&A with strict non-advice disclaimers.
   - Wired multipart upload, Voice Q&A mic button, and interactive 2-doc comparison panel in `DocumentsWorkspace.tsx`.
6. **Scam Shield:**
   - Added `redact_sensitive_payload` (strips OTP/PIN/CVV/card/long digits **before** external LLM calls and DB inserts), enhanced URL analysis (IP-literal hosts, punycode `xn--`, risky TLDs, brand mismatch, shorteners, HTTP, `@` spoofing), sender/channel signals, confidence score, and optional `sarvam-105b` model-backed JSON analysis with non-verdict enforcement.
   - Wired real `POST /api/v1/safety/analyses/{id}/share` on authenticated accounts while keeping `/demo` strictly local.
7. **Infrastructure:**
   - Real **Resend HTTPS REST adapter** (`apps/api/app/integrations/email.py`) gated on `RESEND_API_KEY`/`EMAIL_FROM` AND `approved_to_send=True`.
   - **Redis queue dispatcher** (`apps/api/app/integrations/jobs.py`) + worker entrypoint (`apps/api/app/worker.py`) — **LIVE-VERIFIED** on local Docker `setu-redis` (`redis:8-alpine` on `127.0.0.1:6379`, `redis==6.4.0`, `REDIS_URL` set locally, `redisQueue: true`): verified `story_processing` (`retrying` → `completed`, `sceneCount: 3`), `document_extraction` (`completed`, `category: insurance`), and poison job (`retrying` → `failed` → DLQ after 3 attempts).
   - **Document OCR fallback (`windows-local-ocr`)**: verified offline WinRT OCR on a generated PNG (`Hospital Lab Bill Report Visit date 2027-02-10 Total Rs. 3,450`) and real `pypdf` digital PDF extraction + comparison (`LIC Family Policy Renewal Notice`).
   - In-app reminder delivery (`POST /families/{id}/reminders/{rid}/deliver`).
   - Safe operator readiness endpoint (`GET /api/v1/system/health-detail`, boolean flags only, zero secrets, returns `401` when called anonymously via web BFF).

---

## 3. Prior Live Verification Evidence (2026-12-27) + Sprint Runtime Checks (2026-12-28)

### A. Live Database (`setu-dev`, PostgreSQL 17)
- Migrations `000001–000006` applied cleanly: `36` tables, `36` RLS-enabled, `83` public policies, `3` storage policies, `4` private buckets.
- `supabase/tests/rls_isolation_test.sql` returned **`RLS_ISOLATION_TESTS_PASSED`**.
- 2026-12-27 authenticated 10-workspace E2E wrote and persisted live rows (`families=1`, `family_memberships=1`, `family_invitations=1`, `conversations=1`, `messages=1`, `commitments=1`, `commitment_events=2`, `family_events=1`, `memories=1`, `stories=1`, `safety_analyses=1`, `trusted_contacts=1`, `audit_events=1`, `raw_otp_leaked=0`).

### B. 2026-12-28 Live Endpoint, Security & Demo Browser Checks
- FastAPI `/health/live` → `200`, `/health/ready` → `200` (`ready`, `postgrestConfigured: true`, `authConfigured: true`), `/api/v1/system/health-detail` → `200` (zero secrets).
- Unauthenticated BFF guards → `/api/v1/assistant/chat`, `/api/v1/assistant/stt`, `/api/v1/documents/compare`, `/api/v1/safety/analyze`, `/api/v1/system/health-detail` all `401`; `/app` → `307 /login`.
- Browser QA on `/demo/storyworld`, `/demo/documents`, `/demo/safety`:
  - `/demo/storyworld`: `"Motion-illustrated fallback · Not generated video"` badge, Auto-play/Pause, Read aloud, Subtitles On, Translated all verified cleanly (1 pre-existing seeded data-URI `<audio>` console error: `net::ERR_CACHE_OPERATION_NOT_SUPPORTED`).
  - `/demo/documents`: Voice Q&A mic button + interactive 2-doc comparison verified (`0` console errors; fixed missing `id`/`name` issue on compare `<select>` elements).
  - `/demo/safety`: Sender/Channel fields, `HIGH RISK`, 5 warning signs, non-verdict wording verified (`0` console errors/warnings/issues).
- Secret scan across `agents/`, `apps/api/app/`, `apps/api/tests/`, `apps/web/src/`: **`TOTAL_SECRET_HITS=0`**.

---

## 4. Credential & Infrastructure Blocker Checklist (No Secret Values Recorded)

| Env Var / Service | Where to Configure | What Is Blocked |
| :--- | :--- | :--- |
| `SARVAM_API_KEY` | `apps/api/.env` (server-side only) | Live Saaras STT, Bulbul TTS, Mayura/Doc Translate, Sarvam-105B, Sarvam Vision OCR |
| `DATABASE_URL` | `apps/api/.env` | Direct `asyncpg` / SQLAlchemy SSL pool (PostgREST HTTPS gateway with ES256 JWT is live) |
| `SUPABASE_SERVICE_ROLE_KEY` | `apps/api/.env` | Signed private bucket upload/download URLs (`setu-memories`, `setu-voice`, `setu-documents`, `setu-storyworld`) |
| `RESEND_API_KEY` + `EMAIL_FROM` | `apps/api/.env` | Live invitation emails (requires explicit send approval) |
| `REDIS_URL` | `apps/api/.env` + `redis==6.4.0` | **RESOLVED locally** (`setu-redis` Docker `redis:8-alpine`, `redisQueue: true`, worker live) |
| `SENTRY_DSN` / `OTEL_EXPORTER_OTLP_ENDPOINT` | Production runtime env | External APM/error monitoring |
| Local `tesseract` / `ffmpeg` | Host OS | Optional local OCR/audio transcoding fallback |

---

## 5. Permanent Git and Release Policy

1. **NEVER** push/commit directly to `main` or merge feature branches directly into `main`.
2. Preserve PRs **#20, #21, #22, #23, and #24** — merge order when approved: **PR #24 → PR #20 → `develop`**, alongside PR #21, PR #22, and PR #23 into `develop`.
3. Open **exactly one** final release PR (`develop` → `main`) only after full integration verification and owner approval.
