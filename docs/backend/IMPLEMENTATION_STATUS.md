# Setu Backend, AI & Full-Stack Implementation Status

**Last Updated:** 2026-12-28 (Authenticated Live E2E Verification Complete)  
**Supabase Project:** `setu-dev` (`zehysvtsqcsfaimjdiqk`, `ap-south-1`, PostgreSQL `17.12.0.012`, Free Plan)  
**Google Cloud OAuth Project:** `setu-dev-519011` (`Setu Dev Web`, minimal default scopes `openid`/`email`/`profile`)  
**Sarvam AI Account:** Free plan (`1,005.73` credits left prior to smoke tests, `No payments yet`; dedicated key `setu-dev-local` stored strictly in gitignored `apps/api/.env`, `NaviSuRe` untouched)

---

## 1. Branch & PR Ownership Map (All Open, None Merged, `main`/`develop` Untouched)

| Workstream | Branch | Pull Request | Status |
| :--- | :--- | :--- | :--- |
| Frontend (Stage 0–3, `/demo`, Visual Transformation) | `sanjit/frontend` | [PR #20](https://github.com/ChVramaraju/Setu/pull/20) (`6703d16` → `develop`) | `OPEN`, `MERGEABLE`, preserved untouched |
| Database Schema, Migrations & RLS (`000001–000006`) | `nikhil/database` | [PR #21](https://github.com/ChVramaraju/Setu/pull/21) (`8569ef7` → `develop`) | `OPEN`, `MERGEABLE`, live-verified (`RLS_ISOLATION_TESTS_PASSED`); missing `UPDATE` policy/grant on `story_processing_jobs` noted below |
| Backend API (FastAPI `/api/v1`, **36/36 tables**, live Sarvam + Redis) | `ramaraju/backend` | [PR #22](https://github.com/ChVramaraju/Setu/pull/22) (→ `develop`) | `OPEN`, `MERGEABLE`, `ruff`/`mypy` (`47` files)/`36/36` pytest green |
| AI / ML Sarvam Adapters (live-validated contract fixes) | `sanjay/ai-ml` | [PR #23](https://github.com/ChVramaraju/Setu/pull/23) (`7da72be` → `develop`) | `OPEN`, `MERGEABLE`, `ruff` clean, `10/10` pytest |
| Auth, BFF Proxy, Portal Sync & Core Sprint UI | `sanjit/auth-integration` | [PR #24](https://github.com/ChVramaraju/Setu/pull/24) (→ `sanjit/frontend`) | `OPEN`, `MERGEABLE`, `typecheck=0`, `lint=0`, `36/36` Vitest, `43`-route build |

---

## 2. Live Sarvam AI Verification Evidence (2026-12-28 — Zero Sensitive Data Sent)

Three real-API-only contract bugs were caught and fixed during live verification:
1. `saaras:v4` `keyterms`: switched multipart form encoding from repeated keys to `json.dumps(clean_terms)` (`400` → `200`).
2. `sarvam-105b` reasoning model: defaulted interactive dialogue & Scam Shield JSON to `sarvam-105b-conversations` and enforced `max_tokens >= 1024` for `sarvam-105b` so `reasoning_content` never starves `content`.
3. `sarvam-vision` `/doc-ai/v1/job/parse`: changed `output_format` from `"markdown"` to `"md"` (`400 OUTPUT_FORMAT_INVALID` → `200` job queued).

| Integration | Status | Model | Latency | Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **Bulbul TTS (en-IN)** | **LIVE** | `bulbul:v4-flash` | `1424 ms` | `88,364` WAV bytes (`reqId: 20261228_f021719e-e7ac-4372-92da-683e2a5c0cc7`) |
| **Saaras STT (en-IN + `keyterms`)** | **LIVE** | `saaras:v4` | `1396 ms` | Transcript `'Hello family, welcome to Setu.'` (`reqId: 20261228_dcac0d0f-ea80-44f2-a920-d40283ce4b68`) |
| **Telugu TTS → STT Round-Trip** | **LIVE** | `bulbul:v4-flash` → `saaras:v4` | `1195 ms` / `1088 ms` | `65,324` WAV bytes → exact `'నమస్కారం కుటుంబం.'` (`te-IN`) |
| **Mayura Translate (`en-IN`→`te-IN`)** | **LIVE** | `mayura:v1` (`modern-colloquial`) | `1512 ms` | `'Good evening! ఎలా ఉన్నారు?'` (`reqId: 20261228_b727aa42-6414-4850-8ba9-6081aa97621d`) |
| **Sarvam Translate (`en-IN`→`hi-IN`)** | **LIVE** | `sarvam-translate:v1` (`formal`) | `1391 ms` | `'घर में आपका स्वागत है।'` (`reqId: 20261228_45ede579-c2fc-4f82-b2a8-f18ab34d5b5a`) |
| **Sarvam 105B Reasoning** | **LIVE** | `sarvam-105b` | `2239 ms` | `prompt=61`, `completion=379` (`reasoning=363`), `total=440` |
| **SetuSupervisor (`reminder_briefing`)** | **LIVE** | `sarvam-105b-conversations` | `1182 ms` | `fallback=False`, grounded strictly in synthetic briefing context |
| **SetuSupervisor (`memory_commitment`)** | **LIVE** | `sarvam-105b-conversations` | `1082 ms` | `confirmReq=True`, `fallback=False` |
| **Sarvam Vision / Doc AI Parse** | **LIVE** (job submit) | `sarvam-vision` (`/doc-ai/v1/job/parse`) | `1035 ms` | `jobId: 01a2bb5c-9f6b-74d0-95c4-781dd0988c3a`, `status: pending` |
| **Scam Shield Model Analysis** | **LIVE** | `sarvam-105b-conversations` | — | `source: sarvam-105b`, `risk: high_risk`, `conf: 0.95` (OTP redacted pre-LLM) |
| **Error & Timeout Guards** | **LIVE** | `SarvamProvider` | — | Bad key → `SARVAM_HTTP_403` (`502`, zero leak); `0.001s` timeout → `PROVIDER_TIMEOUT` (`504`, `retryable=True`) |

---

## 3. Authenticated Live E2E Verification Evidence (2026-12-28 — Synthetic Data Only)

| Flow | Classification | Evidence |
| :--- | :--- | :--- |
| **Auth (Google OAuth → `/app`)** | **LIVE VERIFIED** | Authenticated redirect into `/app`, `Connected session`, `0` JS errors |
| **Global Setu Voice Assistant** | **LIVE VERIFIED** *(hardware mic STT untested)* | `"Live Sarvam 105B connected server-side."`; `/assistant/chat` `200` (`2.4–6.0s`) & `/assistant/tts` `200` (`3.0–9.7s`, `bulbul:v4-flash`); grounded English briefing, confirmation-gated commitment save (`Confirm & save` / `Dismiss`), fluent Telugu reply, `SPEAKING` + `Interrupt` UI |
| **StoryWorld** | **LIVE VERIFIED** *(1 RLS gap below)* | `POST /stories` `201` (`E2E Live Story 1228`), `POST .../process` `200` (`3.9s`), Redis job `6c369c08-737c-4993-bbd1-d4da748ac231` completed (attempt 1), real Mayura Telugu→English translation persisted across reload, 3 scenes created, explicit **`Motion-illustrated fallback · Not generated video`** label |
| **Scam Shield** | **LIVE VERIFIED** | `"Live Sarvam 105B contextual reasoning active"`; `42s/45s` timeout fix resolved `21.9s` cold timeout; Test 2 returned `200` (`2.4s`), **`HIGH RISK` · `sarvam-105b · 95% confidence`**, non-verdict explanation, 6 indicators, 5 safe next steps, OTP redacted to `[REDACTED]` pre-display & absent after reload |
| **Document Companion** | **LIVE (API/Domain)** / **BLOCKED (Browser upload)** | Chrome MCP `upload_file` denied by configured workspace roots; FastAPI `TestClient` verified `POST /documents/extract-file` (`synthetic_lic_2027.pdf` `201` `local-pdf-text`, `synthetic_bill_2028.png` `201` `windows-local-ocr`, both `jobMode: redis-queue` — worker jobs `74848491-...` & `35741de2-...` completed), `POST /documents/compare` `200`, `POST /documents/{id}/ask` `200` (`1991.7ms`, `sarvam-105b`), `POST /documents/{id}/ocr-job` `501` (`SIGNED_STORAGE_REQUIRED`) |

### Known Issues & Exact Remaining Work
- **Missing RLS `UPDATE` policy/grant on `public.story_processing_jobs`:** `000002` grants `SELECT`, `000003` grants `SELECT`, `000004` adds `INSERT` policy/grant (`story_jobs_insert_owner`), with **no `UPDATE` policy or grant** for `authenticated`. `vault.py` runs with caller JWT, so pipeline status updates silently affect `0` rows and steps 3–5 show `AWAITING BACKEND`/`PENDING` after reload even though translation and 3 scenes persist. Fix: additive migration `20261227000007_story_jobs_update_policy.sql` on `nikhil/database`.
- **`safety_analyses` schema lacks `confidence` column:** `95% confidence` displays on the live analysis response immediately, not after reload.
- **Browser file-upload automation root restriction:** Chrome DevTools MCP `upload_file` rejected local fixture paths outside configured MCP workspace roots.
- **Hardware microphone STT in browser:** `saaras:v4` is live-verified via API smoke test (English + Telugu); live browser mic capture was not exercised in automation.
- **Credential-gated items still `BLOCKED`:** `SUPABASE_SERVICE_ROLE_KEY` (signed Storage URLs & Sarvam Vision OCR byte fetch), `DATABASE_URL` (direct `asyncpg` pool; PostgREST active), `RESEND_API_KEY`/`EMAIL_FROM` (invitation email; `approved_to_send=False`).
- **Pre-existing minor warnings:** Chrome intermediate-navigation `issue`, `/demo/storyworld` seeded data-URI `<audio>` cache warning, Vitest canvas/CJS/`next/image` `quality=90` warnings, Starlette `httpx` & `pytest-asyncio` deprecation warnings.

---

## 4. Infrastructure & Other Service Status

| Service | Status | Notes |
| :--- | :--- | :--- |
| **Supabase Auth & PostgREST (`setu-dev`)** | **LIVE** | `authConfigured: true`, `postgrestConfigured: true`, `RLS_ISOLATION_TESTS_PASSED`, 10-workspace + 2026-12-28 E2E verified |
| **Local Redis & Worker (`setu-redis`)** | **LIVE** | `redis:8-alpine` (`127.0.0.1:6379`, `PONG`), `redisQueue: true`, retry/DLQ + 3 real jobs completed (`story_processing` + 2× `document_extraction`) |
| **Digital PDF Extraction & Offline OCR** | **LIVE** | `pypdf` (`local-pdf-text`) + Windows WinRT OCR (`windows-local-ocr`) verified end-to-end |
| **Signed Storage URLs** | **BLOCKED** | `SUPABASE_SERVICE_ROLE_KEY` unset |
| **Direct `asyncpg` Pool** | **BLOCKED** | `DATABASE_URL` unset (PostgREST HTTPS gateway active) |
| **Resend Invitation Email** | **BLOCKED** | `RESEND_API_KEY` / `EMAIL_FROM` unset (`approved_to_send=False` guard active) |
| **Social / Messaging Integrations** | **DEFERRED** | WhatsApp, Instagram, Facebook, Gmail, Telegram locked off |

---

## 5. Permanent Git and Release Policy
1. **NEVER** push/commit directly to `main` or merge feature branches directly into `main`.
2. Preserve PRs **#20–#24** — merge order when approved: **PR #24 → PR #20 → `develop`**, alongside PRs **#21, #22, #23 → `develop`**.
3. Open **exactly one** final release PR (`develop` → `main`) only after full integration verification and owner approval.
