# Setu Testing Strategy

## Test pyramid
- Unit tests: domain rules, schemas, utilities, reducers and adapters.
- Contract tests: frontend/API schemas, event payloads and provider adapter normalisation.
- Integration tests: PostgreSQL, storage, Redis/worker and auth boundaries.
- End-to-end tests: critical family journeys in a browser.
- AI evaluation: task quality, language coverage, grounding, safety and regression.
- Manual exploratory tests: real devices, accents, noisy environments and elder usability.

## Required test domains
- Identity, membership, role and cross-family isolation.
- Voice session start/stop, permission denial, disconnect and provider failure.
- Transcript/translation separation and language selection.
- Commitment extraction, confirmation, timezones and recurring reminders.
- Pre-call briefing source grounding and permissions.
- Scam Shield false positives/negatives and uncertainty.
- Document OCR/extraction quality, page evidence and sensitive access.
- Story fidelity, consent, generated-media labelling and playback.
- Child/guardian permissions and accessibility.
- Export/deletion lifecycle and object storage cleanup.

## Tooling direction
- Web: Vitest, React Testing Library, Playwright, axe-core.
- Backend: Pytest, Ruff, Mypy.
- Database: migration tests, RLS tests and synthetic fixtures.
- AI: versioned evaluation datasets and human-reviewed benchmark examples.

## CI gates
Formatting/lint, type checks, unit tests, contract tests and build must pass before merge. Integration/E2E and security checks should be required as the system matures.

## Test data policy
Use synthetic or explicitly licensed data. Never commit real family recordings, documents, phone numbers, credentials or private conversations.

## Release acceptance
No critical permission leak, no unhandled secret exposure, core flows work, failures are visible, accessibility has been checked, and limitations are documented.