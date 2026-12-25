# Cross-Application Tests

This directory contains tests that validate behaviour across service boundaries.

## Areas
- Contract tests for API and event schemas.
- Integration tests across API, database, storage and workers.
- End-to-end family journeys.
- Security and permission isolation tests.
- Performance and reliability tests.
- Synthetic fixtures and test data builders.

Unit tests should generally live close to the owning application/package. Use synthetic or explicitly licensed data only. Never commit real family conversations, documents, audio or credentials.