# Contributing to Setu

## Branch model
- `main`: approved production release only. **NEVER** push, commit, or merge individual feature/workstream branches directly into `main`.
- `develop`: the **only** integration branch and the only release candidate once fully verified.
- `sanjit/frontend`: frontend workstream.
- `ramaraju/backend`: backend workstream.
- `sanjay/ai-ml`: AI/ML workstream.
- `nikhil/database`: database workstream.

Each developer pushes to their respective ownership branch. Open workstream pull requests targeting `develop`, except where an explicitly reviewed dependency requires an intermediate target (e.g., stacked PR #24 targeting `sanjit/frontend` before PR #20 merges to `develop`). All frontend, backend, database, authentication, and AI/ML integration happens in `develop`. Resolve conflicts carefully without overwriting another developer's work.

## Final release procedure
A push to a workstream branch does not mean the application is integrated, and an individual PR does not mean the application is production-ready. Do not open the final release PR until the entire application is integrated and verified in `develop` (real database connectivity, authentication, APIs, AI integrations, frontend connections, security, and automated tests). When ready:
1. Ensure `develop` contains the complete, verified application.
2. Open **exactly one** final release PR: `develop` → `main`.
3. Provide the complete verification report.
4. Wait for the project owner's explicit approval before merging.

Preserve existing open PRs (#20, #21, #22, #23, and #24); do not close, overwrite, or merge them blindly.

## Before starting
1. Read README and relevant docs in `docs/`.
2. Pull latest `develop` and merge/rebase it into your work branch as agreed.
3. Check API, event and database contracts.
4. Confirm ownership and dependencies with affected teammates.
5. Create a focused issue/task with acceptance criteria.

## Pull requests
- Small, focused and reviewable changes.
- Explain purpose, scope, testing, screenshots (UI), risks and migration impact.
- Link related issue and update docs.
- Include tests and evidence.
- Never include secrets, real family data or unlicensed assets.
- Request review from owners of affected boundaries.
- Resolve review comments and ensure CI passes before merge.

## Commit style
Use Conventional Commit style, e.g. `feat(web): add family feed`, `fix(api): enforce family membership`, `docs: clarify voice session lifecycle`, `test(db): cover cross-family RLS`.

## Shared contracts
Changes to schemas, API responses, events, database semantics or provider interfaces require coordination across owners before implementation. Prefer backwards-compatible changes.

## Done means
Code, tests, documentation, security/privacy checks and error states are complete. A mock must be labelled as a mock. A feature is not complete because its UI exists.