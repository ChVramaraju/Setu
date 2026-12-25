# Infrastructure

Owns reproducible local environments, deployment definitions and operational configuration.

## Planned areas
- Docker and Docker Compose assets.
- Deployment manifests and environment templates.
- Monitoring, logging and tracing configuration.
- Security and backup runbooks.
- Developer scripts and environment validation.

## Rules
Do not commit secrets, production data or private keys. Keep environment-specific configuration separate. Document rollback, backup/restore and incident procedures. Select hosting only after verifying WebSocket/streaming, background workers, storage, region and cost requirements.