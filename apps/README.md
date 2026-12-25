# Applications Workspace

This workspace contains independently testable runtime applications.

- `web/`: Next.js family-facing product.
- `api/`: FastAPI application API and domain boundary.
- `ml-worker/`: asynchronous AI/media processing.
- `voice-service/`: authenticated real-time voice session transport.

Each application owns its runtime configuration and tests while sharing approved contracts from `packages/`. Avoid creating a new service without an ADR documenting the operational reason.