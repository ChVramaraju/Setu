# Setu Deployment and Environments

## Environments
- Local: Docker Compose and documented developer setup.
- Preview: isolated per-PR or shared preview where practical.
- Staging: production-like configuration with synthetic data.
- Production/demo: least-privilege credentials, monitoring and controlled data.

## Deployment components
- Web application.
- FastAPI application.
- Voice service if separated for streaming/runtime needs.
- Background worker.
- PostgreSQL and object storage.
- Redis only if selected for queues/session coordination.
- External AI provider APIs.

## Configuration
- Use environment-specific secrets.
- Keep `.env.example` limited to variable names and safe placeholders.
- Validate required configuration at startup.
- Never commit actual keys, tokens, service-role credentials or production URLs containing secrets.

## Release process
1. Feature PR into develop.
2. CI and reviewer approval.
3. Integration testing on develop.
4. Promote approved release to main.
5. Deploy preview/staging and smoke test.
6. Production/demo deployment with rollback plan.
7. Record release version and known issues.

## Runtime considerations
Verify WebSocket/streaming support, worker process support, persistent storage, regional latency, concurrency limits, provider egress and deployment cost before choosing hosts.

## Rollback
Keep deploy artefacts/versioned releases, backward-compatible migrations where possible and a documented rollback procedure. Never roll back database state destructively without a reviewed recovery plan.