# Setu Backend, AI & Full-Stack Implementation Status

**Last Updated:** 2026-12-28 (Real Sarvam AI + Redis Activation Verified)  
**Supabase Project:** `setu-dev` (`zehysvtsqcsfaimjdiqk`, `ap-south-1`, PostgreSQL `17.12.0.012`, Free Plan)  
**Google Cloud OAuth Project:** `setu-dev-519011` (`Setu Dev Web`, minimal default scopes `openid`/`email`/`profile`)  
**Sarvam AI Account:** Free plan (`1,005.73` credits left prior to smoke tests, `No payments yet`; dedicated key `setu-dev-local` stored strictly in gitignored `apps/api/.env`, `NaviSuRe` untouched)

---

## 1. Branch & PR Ownership Map (All Open, None Merged, `main`/`develop` Untouched)

| Workstream | Branch | Pull Request | Status |
| :--- | :--- | :--- | :--- |
| Frontend (Stage 0–3, `/demo`, Visual Transformation) | `sanjit/frontend` | [PR #20](https://github.com/ChVramaraju/Setu/pull/20) (`6703d16` → `develop`) | `OPEN`, `MERGEABLE`, preserved untouched |
| Database Schema, Migrations & RLS (`000001–000006`) | `nikhil/database` | [PR #21](https://github.com/ChVramaraju/Setu/pull/21) (`8569ef7` → `develop`) | `OPEN`, `MERGEABLE`, live-verified (`RLS_ISOLATION_TESTS_PASSED`) |
| Backend API (FastAPI `/api/v1`, **36/36 tables**, live Sarvam + Redis) | `ramaraju/backend` | [PR #22](https://github.com/ChVramaraju/Setu/pull/22) (→ `develop`) | `OPEN`, `MERGEABLE`, `ruff`/`mypy` (`47` files)/`36/36` pytest green |
| AI / ML Sarvam Adapters (live-validated contract fixes) | `sanjay/ai-ml` | [PR #23](https://github.com/ChVramaraju/Setu/pull/23) (→ `develop`) | `OPEN`, `MERGEABLE`, `ruff` clean, `10/10` pytest |
| Auth, BFF Proxy, Portal Sync & Core Sprint UI | `sanjit/auth-integration` | [PR #24](https://github.com/ChVramaraju/Setu/pull/24) (`fab7a79` → `sanjit/frontend`) | `OPEN`, `MERGEABLE`, `typecheck=0`, `lint=0`, `36/36` Vitest, `43`-route build |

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

## 3. Infrastructure & Other Service Status

| Service | Status | Notes |
| :--- | :--- | :--- |
| **Supabase Auth & PostgREST (`setu-dev`)** | **LIVE** | `authConfigured: true`, `postgrestConfigured: true`, `RLS_ISOLATION_TESTS_PASSED`, 2026-12-27 10-workspace E2E verified |
| **Local Redis & Worker (`setu-redis`)** | **LIVE** | `redis:8-alpine` (`127.0.0.1:6379`, `PONG`), `redisQueue: true`, retry/completion/DLQ verified |
| **Digital PDF Extraction & Offline OCR** | **LIVE** | `pypdf` (`local-pdf-text`) + Windows WinRT OCR (`windows-local-ocr`) verified on real files |
| **Next.js BFF → FastAPI Browser E2E (authenticated)** | **IMPLEMENTED / PARTIAL** | `sarvam: true`, `redisQueue: true` live through BFF; fresh browser Google sign-in needed to run live authenticated click-through of Voice/StoryWorld/Docs/Scam Shield |
| **Signed Storage URLs** | **BLOCKED** | `SUPABASE_SERVICE_ROLE_KEY` unset |
| **Direct `asyncpg` Pool** | **BLOCKED** | `DATABASE_URL` unset (PostgREST HTTPS gateway active) |
| **Resend Invitation Email** | **BLOCKED** | `RESEND_API_KEY` / `EMAIL_FROM` unset (`approved_to_send=False` guard active) |
| **Social / Messaging Integrations** | **DEFERRED** | WhatsApp, Instagram, Facebook, Gmail, Telegram locked off |

---

## 4. Permanent Git and Release Policy
1. **NEVER** push/commit directly to `main` or merge feature branches directly into `main`.
2. Preserve PRs **#20–#24** — merge order when approved: **PR #24 → PR #20 → `develop`**, alongside PRs **#21, #22, #23 → `develop`**.
3. Open **exactly one** final release PR (`develop` → `main`) only after full integration verification and owner approval.
