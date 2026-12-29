# Project Governance and Branch Rules

## Branches
- `main`: stable release only.
- `develop`: shared integration and documentation baseline.
- `sanjit/frontend`: frontend workstream.
- `ramaraju/backend`: backend workstream.
- `sanjay/ai-ml`: AI/ML workstream.
- `nikhil/database`: database workstream.

## Flow
Workstream branch → pull request → `develop` → complete integration verification on `develop` → **one** final release PR (`develop` → `main`) → project owner approval → merge.

## Permanent Git and release policy
1. **NEVER** push code directly into `main`.
2. **NEVER** commit directly to `main`.
3. **NEVER** merge individual feature/workstream branches directly into `main`.
4. Every developer pushes to their respective ownership branch (`sanjit/frontend`, `ramaraju/backend`, `nikhil/database`, `sanjay/ai-ml`).
5. Target `develop` for workstream PRs, except where an explicitly reviewed dependency requires a different intermediate target (e.g., PR #24 stacked on `sanjit/frontend`).
6. `develop` is the **only** integration branch and the **only** release candidate. All frontend, backend, database, authentication, and AI/ML integration happens in `develop`.
7. Resolve integration conflicts carefully without overwriting another developer's work.
8. Verify the complete application in `develop` (real database connectivity, authentication, APIs, AI integrations, frontend connections, security, and automated tests).
9. Do not open the final release PR until the entire application is developed and verified.
10. Open **exactly one** final release PR (`develop` → `main`) with a complete verification report, and wait for explicit project owner approval before merging.

A successful push to a workstream branch does not mean the application is integrated, and a successful individual PR does not mean the application is production-ready.

### Protected in-flight PRs
Preserve PRs **#20** (`sanjit/frontend` → `develop`), **#21** (`nikhil/database` → `develop`), **#22** (`ramaraju/backend` → `develop`), **#23** (`sanjay/ai-ml` → `develop`), and **#24** (`sanjit/auth-integration` → `sanjit/frontend`). Do not close, overwrite, or merge them blindly. Merge PR #24 into `sanjit/frontend` prior to PR #20 merging into `develop` (or retarget #24 to `develop` if #20 lands first).

## Protection recommendations
Configure GitHub rulesets/branch protection in repository settings:
- Require pull requests for main and develop.
- Require at least one approval for main; require relevant owner review for cross-boundary changes.
- Require CI checks before merge once workflows exist.
- Dismiss stale approvals after new commits.
- Require conversation resolution.
- Block force pushes and branch deletion on main/develop.
- Restrict direct pushes to main; allow only approved release merges.
- Consider requiring linear history and signed commits if team workflow supports them.

**Current status:** These are recommendations documented for manual configuration. Do not assume GitHub protection is enabled until repository settings confirm it.

## Ownership
- Sanjith: frontend.
- Ramaraju: API/backend and integration coordination.
- Sanjay: AI/ML and provider evaluation.
- Nikhil: database, migrations and RLS.
- Cross-cutting decisions require review from affected owners.