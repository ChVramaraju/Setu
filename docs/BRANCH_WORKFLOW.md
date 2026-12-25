# Workstream Branch Workflow

## Branch responsibilities
- `sanjit/frontend`: web experience, UI components, accessibility and frontend tests.
- `ramaraju/backend`: API, domain services, backend integration and voice-service coordination.
- `sanjay/ai-ml`: Sarvam/provider adapters, AI orchestration, model evaluation and ML worker.
- `nikhil/database`: schema, migrations, RLS, storage policies and data integrity.
- `develop`: integration, shared contracts and complete documentation baseline.
- `main`: approved stable release.

## Daily workflow
1. Start from the latest relevant workstream branch.
2. Pull latest `develop` and integrate it into your workstream branch before starting dependent tasks.
3. Make focused commits.
4. Push your branch and open a PR targeting `develop`.
5. Add reviewers from affected workstreams for cross-boundary changes.
6. Resolve contract conflicts before merging.
7. Run integration checks on develop.
8. Promote to main only after explicit release approval.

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