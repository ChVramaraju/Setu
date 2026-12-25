# Project Governance and Branch Rules

## Branches
- `main`: stable release only.
- `develop`: shared integration and documentation baseline.
- `sanjit/frontend`: frontend workstream.
- `ramaraju/backend`: backend workstream.
- `sanjay/ai-ml`: AI/ML workstream.
- `nikhil/database`: database workstream.

## Flow
Workstream branch → pull request → develop → integration verification → approved release PR → main.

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