# Testing & Verification Guide

## Automated Quality Suites

### Frontend (`apps/web`)
```powershell
pnpm typecheck:web   # tsc --noEmit
pnpm lint:web        # eslint . (ESLint 9.39.5)
pnpm test:web        # vitest run (Vitest 4.1.12 + Testing Library 16.3.3)
pnpm build:web       # next build (Next.js 16.5.3 Turbopack)
```
Latest verified baseline on `develop` (`113f549` — identical file tree to `main` `0afc35d`): `tsc` `0` errors, `eslint` `0` errors, **13/13 Vitest files (61/61 tests)** passed, `next build` passed (`41` routes).

### Backend & AI Adapters (`apps/api`, `agents/`)
```powershell
cd apps/api
uv run pytest -q                # Pytest 9.2.0 + pytest-asyncio 1.5.0
uv run ruff check app tests     # Ruff 0.17.8
uv run mypy app tests           # Mypy 1.20.2
cd ../..
uv run --project apps/api pytest agents/tests/test_sarvam_adapters.py
```
Latest verified baseline on `develop` (`113f549`): **71 passed** in `apps/api/tests`, **10 passed** in `agents/tests/test_sarvam_adapters.py`, `ruff` clean, `mypy` clean across **60 files**.

### Database RLS SQL Suites (`supabase/tests/`)
- `rls_isolation_test.sql` — cross-family read/write denial, sole-admin protection, triggers
- `story_jobs_rls_test.sql` — migration `000007` column-level `UPDATE` enforcement
- `invitations_rls_test.sql` — migration `000010` recipient-scoped invitations
- `excess_privileges_test.sql` / `maintain_privilege_test.sql` — tests for unapplied migrations `000008` / `000009`

### Continuous Integration (`.github/workflows/ci.yml`)
GitHub Actions (`Setu CI`) runs on PRs and pushes to `develop` and `main`:
- **`Web typecheck and lint`** (`Node 22`, `pnpm 10.26.0`)
- **`API tests and lint`** (`uv sync`, `pytest`, `ruff check`)

Both checks are **required** by GitHub branch protection on `main` and `develop`.

## Production Verification Snapshot (`main` `0afc35d`)

| Area | Status | Evidence |
| --- | :---: | --- |
| `/health/live` & `/health/ready` | **PASS** | `200 ok` / `200 ready` (`postgrestConfigured`, `authConfigured`, `sarvamConfigured` all `true`) |
| Invalid JWT & unauth guards | **PASS** | `401 INVALID_TOKEN` / `401 AUTH_REQUIRED` |
| CORS allow / deny | **PASS** | Vercel origin `200`, untrusted origin `400` |
| Vercel BFF `/api/v1/system/capabilities` | **PASS** | `200` (`auth.configured:true`, `sarvam:true`, `redisQueue:true`) |
| Google OAuth PKCE redirect | **PASS** | `307` → `setu-dev` authorize, `Secure; HttpOnly; SameSite=Lax` cookies |
| Authenticated `/app` & `/app/family` | **PASS** | Session persisted across reload; live family circle & invitations loaded (`200`) |
| `Talk to Setu` Telugu chat & Bulbul TTS | **PASS** | `sarvam-105b` SSE `200` (`318 ms`), Bulbul TTS `200`/`206` (`4203 ms`) |
| Document text bill + Redis + signed URL + Q&A | **PASS** | `201`, `SARVAM-105B`, `Rs 2,450`, `200` download URL, `DELETE 200` |
| StoryWorld + `setu-worker` Bulbul narration | **PASS** | `4/4` production Redis jobs `completed`/`audio_generated` (`attempt: 1`); `setu-storyworld` WAV `206` |
| Scam Shield OTP redaction | **PASS** | `HIGH RISK`, `sarvam-105b · 95%`, `[REDACTED]`, `DELETE 200` |
| Reminders CRUD | **PASS** | `POST 201`, persisted across reload, deleted via UI |
| Live mic `Saaras` STT & scanned Vision OCR in prod | **NOT TESTED** | Pending dedicated manual check |
| Email delivery (`Resend`) | **NOT TESTED** | `RESEND_API_KEY` unset |

> **Note:** Playwright and `axe-core` are mentioned in older planning docs (`docs/TESTING_STRATEGY.md`) but are **not installed** in `apps/web/package.json`.
