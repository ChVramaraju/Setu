# Setu Documentation Hub

Welcome to the complete technical and product documentation for **Setu** (*Every generation. Every connection. Every memory.*) — deployed at [`https://setu-flame.vercel.app`](https://setu-flame.vercel.app) with backend API at [`https://setu-api-production-2cac4a1a.up.railway.app`](https://setu-api-production-2cac4a1a.up.railway.app).

> **Source-of-truth rule:** Documents in `architecture/`, `product/`, `security/`, `deployment/`, `integrations/`, `development/`, and `JUDGE_GUIDE.md` reflect the **actual verified implementation** on commit `0afc35d`. Earlier specification documents (`PRODUCT_VISION.md`, `FEATURE_SPECIFICATION.md`, etc.) are preserved below for full design history.

## Start Here
- [Root README](../README.md) — product overview, portals, architecture, stack, status, and quick start.
- [Judge & Evaluation Guide](JUDGE_GUIDE.md) — 5–10 minute production test walkthrough, synthetic inputs, and judge-account status.

## Architecture
- [System Architecture](architecture/SYSTEM_ARCHITECTURE.md) — full-stack topology, data flows, and monorepo boundaries.
- [Frontend Architecture](architecture/FRONTEND_ARCHITECTURE.md) — Next.js 16 App Router, BFF proxy, Zustand store, Midnight Embrace system.
- [Backend Architecture](architecture/BACKEND_ARCHITECTURE.md) — FastAPI modular routers, domain layer, `DataGateway`, error envelope, all `111` `/api/v1` endpoints.
- [Database Architecture](architecture/DATABASE_ARCHITECTURE.md) — 36 PostgreSQL tables, migrations `000001`–`000010`, triggers, and storage buckets.
- [AI Architecture](architecture/AI_ARCHITECTURE.md) — `SetuSupervisor`, 6 internal specialists, multilingual detection, safety boundaries.
- [Background Processing](architecture/BACKGROUND_PROCESSING.md) — Redis queue, `setu-worker`, retry/DLQ, ephemeral audio pattern.
- [Folder Architecture](architecture/FOLDER_ARCHITECTURE.md) — original monorepo layout guide.

## Product & User Experience
- [Product Overview](product/PRODUCT_OVERVIEW.md) — problem, audience, design identity, and hackathon alignment.
- [User Guide](product/USER_GUIDE.md) — practical guide for elders, caregivers, young adults, and children.
- [User Flows](product/USER_FLOWS.md) — Mermaid sequence/flowchart diagrams for core journeys.
- [Portals & Features](product/PORTALS_AND_FEATURES.md) — every frontend route, UI state, API, DB table, and AI dependency.

## Security & Privacy
- [Authentication](security/AUTHENTICATION.md) — PKCE Google OAuth, email/password, `token_hash`, ES256 JWKS, cookie flags.
- [Authorization & RLS](security/AUTHORIZATION_AND_RLS.md) — family roles, `SECURITY DEFINER` helpers, 71 active policies, recipient-scoped invites.
- [Privacy & Storage](security/PRIVACY_AND_STORAGE.md) — 4 private buckets, caller-JWT signed URLs, OTP redaction, consent/export/deletion.

## Integrations
- [Sarvam AI](integrations/SARVAM_AI.md) — `saaras:v4`, `bulbul:v4-flash`, `mayura:v1`, `sarvam-translate:v1`, `sarvam-105b`, `sarvam-vision`.
- [Supabase](integrations/SUPABASE.md) — `setu-dev` configuration, PostgREST caller-JWT path, Auth URLs, and Storage.
- [Redis & Workers](integrations/REDIS_AND_WORKERS.md) — queue keys, distributed locks, retry policy, and worker deployment.

## Deployment & Operations
- [Deployment Architecture](deployment/DEPLOYMENT_ARCHITECTURE.md) — Vercel + Railway + Supabase topology, CORS, resource/cost profile.
- [Production Deployment](deployment/PRODUCTION_DEPLOYMENT.md) — live service IDs, env-var matrix, health checks, troubleshooting, and polish backlog.

## Development
- [Local Setup](development/LOCAL_SETUP.md) — Node 22, pnpm 10, Python 3.13, uv, Docker Redis, dev servers.
- [Environment Configuration](development/ENVIRONMENT_CONFIGURATION.md) — complete verified env-var matrix (names only, zero secrets).
- [Testing](development/TESTING.md) — Vitest, Pytest, Ruff, Mypy, SQL RLS suites, and production verification matrix.
- [Contributing](development/CONTRIBUTING.md) — branching, PR rules, and ownership boundaries.

## Status Vocabulary
- **Production-Verified:** tested live on `https://setu-flame.vercel.app` and `https://setu-api-production-2cac4a1a.up.railway.app`.
- **Verified Locally:** tested against local servers and live `setu-dev` / Sarvam / Redis.
- **Implemented, Not Prod-Verified:** code exists and builds/passes unit tests, but not yet exercised end-to-end in production.
- **Fallback / Scoped:** operational using an explicitly disclosed fallback (e.g., StoryWorld motion-illustrated scenes).
- **Intentionally Locked / Not Implemented:** guarded off by policy or absent from runtime dependencies.

## Historical & Specification Documents (Preserved)
1. [Product Vision](PRODUCT_VISION.md) · [Feature Specification](FEATURE_SPECIFICATION.md) · [User Journeys](USER_JOURNEYS.md) · [UX Design System](UX_DESIGN_SYSTEM.md)
2. [Master Tech Stack](MASTER_TECH_STACK.md) · [System Architecture (spec)](SYSTEM_ARCHITECTURE.md) · [API Contracts](API_CONTRACTS.md) · [Database Design](DATABASE_DESIGN.md)
3. [Voice Architecture](VOICE_ARCHITECTURE.md) · [AI & Sarvam Integration](AI_AND_SARVAM_INTEGRATION.md) · [Document Intelligence](DOCUMENT_INTELLIGENCE.md) · [StoryWorld Specification](STORYWORLD_SPECIFICATION.md) · [Safety & Scam Shield](SAFETY_AND_SCAM_SHIELD.md)
4. [Security & Privacy](SECURITY_AND_PRIVACY.md) · [Data Lifecycle](DATA_LIFECYCLE.md) · [Development Roadmap](DEVELOPMENT_ROADMAP.md) · [Testing Strategy](TESTING_STRATEGY.md)
5. [Deployment (spec)](DEPLOYMENT.md) · [Operations](OPERATIONS.md) · [AI Evaluation Plan](AI_EVALUATION_PLAN.md) · [Release Checklist](RELEASE_CHECKLIST.md) · [Branch Workflow](BRANCH_WORKFLOW.md) · [Project Governance](PROJECT_GOVERNANCE.md)
6. [Engineering Foundation](engineering/ENGINEERING_FOUNDATION.md) · [Local Development](engineering/LOCAL_DEVELOPMENT.md) · [Backend Implementation Status](backend/IMPLEMENTATION_STATUS.md)

## Directory Guides
- [apps/](../apps/README.md) · [apps/web/](../apps/web/README.md) · [apps/api/](../apps/api/README.md) · [agents/](../agents/README.md) · [supabase/](../supabase/README.md) · [database/](../database/README.md) · [packages/](../packages/README.md) · [automation/](../automation/README.md) · [document-intelligence/](../document-intelligence/README.md) · [infrastructure/](../infrastructure/README.md) · [tests/](../tests/README.md)
