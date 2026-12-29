# Workstream Branch Workflow

## Branch responsibilities
- `sanjit/frontend`: web experience, UI components, accessibility and frontend tests.
- `ramaraju/backend`: API, domain services, backend integration and voice-service coordination.
- `sanjay/ai-ml`: Sarvam/provider adapters, AI orchestration, model evaluation and ML worker.
- `nikhil/database`: schema, migrations, RLS, storage policies and data integrity.
- `develop`: integration, shared contracts and complete documentation baseline.
- `main`: approved stable release.

## Daily workflow
1. Start from the latest relevant workstream branch (`sanjit/frontend`, `ramaraju/backend`, `nikhil/database`, or `sanjay/ai-ml`).
2. Pull latest `develop` and integrate it into your workstream branch before starting dependent tasks.
3. Make focused commits. **Never** commit or push directly to `main`.
4. Push your ownership branch and open a PR targeting `develop` (use an intermediate target only when an explicitly reviewed dependency requires it, such as a stacked fix PR).
5. Add reviewers from affected workstreams for cross-boundary changes.
6. Resolve integration conflicts in `develop` carefully without overwriting another developer's work.
7. Verify the complete integrated application in `develop` (real database connectivity, authentication, APIs, AI integrations, frontend connections, security/RLS, and automated tests).
8. Only when the entire application is developed and verified in `develop`, open **exactly one** final release PR (`develop` → `main`) with a complete verification report, and wait for explicit project owner approval before merging.

## Permanent Git and release policy
- **NEVER** push directly to `main`, commit directly to `main`, or merge individual feature/workstream branches directly into `main`.
- `develop` is the **only** integration branch and the **only** release candidate once fully verified.
- A successful push to a workstream branch does not mean the application is integrated; a successful individual PR does not mean the application is production-ready.
- Preserve existing PRs **#20, #21, #22, #23, and #24**; do not close, overwrite, or merge them blindly. Respect stacked dependencies: merge PR #24 (`sanjit/auth-integration` → `sanjit/frontend`) into `sanjit/frontend` before PR #20 (`sanjit/frontend` → `develop`) merges into `develop` (or retarget PR #24 to `develop` if PR #20 merges first). Merge PR #21, PR #22, and PR #23 into `develop` carefully, reconciling cross-boundary contracts (including `/v1/...` vs `/api/v1/...` and shared Sarvam client alignment).

## Shared file ownership
- `docs/`: all owners may propose edits; cross-cutting changes require review.
- `packages/shared-schemas` and `packages/shared-types`: coordinated changes only.
- `database/` and `supabase/`: Nikhil owns migrations and policy changes.
- `apps/web/`: Sanjith owns implementation.
- `apps/api/`: Ramaraju owns implementation.
- `agents/`, `ml/`, `apps/ml-worker/`: Sanjay owns implementation.
- `apps/voice-service/`: Ramaraju owns service boundary; Sanjay owns provider/model integration; Sanjith owns client interaction.

## No parallel contract guessing
For any API, database, event or provider interface change, write or update the contract first, obtain agreement from affected owners, then implement.