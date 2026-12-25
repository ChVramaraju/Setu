# Contributing to Setu

## Branch model
- `main`: stable, reviewed release.
- `develop`: integration branch.
- `sanjit/frontend`: frontend workstream.
- `ramaraju/backend`: backend workstream.
- `sanjay/ai-ml`: AI/ML workstream.
- `nikhil/database`: database workstream.

Use feature branches from the relevant owner branch for substantial work. Open pull requests into `develop`; never push feature work directly to `main`.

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