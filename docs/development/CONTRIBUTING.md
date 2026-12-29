# Contributing to Setu

For the full repository-level contribution policy, see root [CONTRIBUTING.md](../../CONTRIBUTING.md), [AGENTS.md](../../AGENTS.md), and [docs/BRANCH_WORKFLOW.md](../BRANCH_WORKFLOW.md).

## Branching & Release Policy

- **Never push directly to `main` or `develop`** (both branches enforce GitHub branch protection: PR required, required CI checks `Web typecheck and lint` and `API tests and lint`, `enforce_admins: true`, force-pushes and deletions disabled).
- Work on your ownership branch or a scoped topic branch (e.g., `docs/premium-readme`):
  - `sanjit/frontend` / `sanjit/auth-integration` — Frontend & Auth (`apps/web`, `packages/`)
  - `ramaraju/backend` — Backend API & deployment (`apps/api`)
  - `nikhil/database` — Schema, migrations & RLS (`supabase/`, `database/`)
  - `sanjay/ai-ml` — AI adapters & evaluation (`agents/`)
- Open PRs into `develop` (or parent feature branch when explicitly stacked).
- Promote `develop` → `main` via a single verified release PR only after integration testing succeeds.

## Pull Request Expectations

1. Keep routers thin; place business logic in `domain/` and `services/`.
2. Update tests and relevant documentation with every meaningful change.
3. Never commit `.env*`, API keys, tokens, OTPs, real family data, or generated build caches (e.g., `tsconfig.tsbuildinfo`).
4. Disclose fallbacks and untested paths honestly — never mark mocked features as production-verified.
5. Pass `pnpm check`, `pytest`, `ruff`, and `mypy` before requesting review.
