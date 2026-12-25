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
- [ ] Develop integration approved.
- [ ] Release PR reviewed.
- [ ] Main updated through approved PR.
- [ ] Deployment smoke test passed.