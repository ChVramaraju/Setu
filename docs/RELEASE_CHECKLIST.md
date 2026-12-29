# Setu Release Checklist

## Product
- [ ] Release scope and known limitations approved.
- [ ] Core user journeys pass end-to-end tests.
- [ ] Mock features are clearly labelled or removed from the release experience.
- [ ] User-facing copy distinguishes facts, suggestions and generated content.

## Security and privacy
- [ ] Authentication and family-level authorisation tested.
- [ ] RLS/storage access tests pass.
- [ ] Secrets and dependency scans reviewed.
- [ ] Consent, export and deletion behaviour verified.
- [ ] No sensitive data in logs, fixtures or screenshots.

## Quality
- [ ] Unit, contract, integration and E2E checks pass.
- [ ] Accessibility review completed.
- [ ] Responsive layouts and reduced motion checked.
- [ ] Voice/device/network/provider failure paths tested.
- [ ] Performance and provider usage reviewed.

## Operations
- [ ] Environment configuration validated.
- [ ] Monitoring and alerting enabled.
- [ ] Backup/restore and rollback plan reviewed.
- [ ] Demo data is synthetic and resettable.
- [ ] Release notes and owner contacts prepared.

## Promotion
- [ ] All workstream PRs (including stacked dependencies such as PR #24 → PR #20) integrated into `develop` without overwriting or duplicating work.
- [ ] No direct commits, pushes, or feature-branch merges made to `main`.
- [ ] Full integrated application verified on `develop` (real DB connectivity, auth, APIs, AI integrations, frontend wiring, security/RLS, and automated tests).
- [ ] Exactly one final release PR opened: `develop` → `main`.
- [ ] Complete verification report attached to the final release PR.
- [ ] Explicit project owner approval received before merging `develop` → `main`.
- [ ] Deployment smoke test passed.