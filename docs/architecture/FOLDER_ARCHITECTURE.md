# Setu Folder Architecture

**Status:** Approved scaffold baseline for incremental implementation.  
**Principle:** Create the stable workspace boundaries now; add implementation files as each capability is developed. Do not pre-create hundreds of empty modules.

## Root layout

```text
Setu/
├── .github/                 # CI, security automation, PR and issue templates
├── apps/
│   ├── web/                 # Next.js family-facing application
│   ├── api/                 # FastAPI modular application API
│   ├── ml-worker/           # Durable asynchronous AI/media jobs
│   └── voice-service/       # Authenticated realtime voice sessions
├── agents/                  # Central orchestrator and bounded specialist workflows
├── automation/              # Scheduled workflows, n8n, notifications and webhooks
├── database/                # Logical schema docs, diagrams, fixtures and policy references
├── document-intelligence/   # Ingestion, OCR, extraction, retrieval and evaluation
├── infrastructure/          # Docker, deployment, monitoring, security and scripts
├── ml/                      # Model registry metadata, datasets, training and evaluation
├── packages/
│   ├── api-client/
│   ├── design-tokens/
│   ├── shared-config/
│   ├── shared-schemas/
│   ├── shared-types/
│   └── shared-utils/
├── supabase/                # Canonical migrations, functions, config and DB tests
├── tests/                   # Cross-application unit/contract/integration/E2E/security/AI tests
├── docs/                    # Product, architecture, engineering, AI, database and security docs
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── pyproject.toml
├── .env.example
├── .gitignore
├── AGENTS.md
├── CONTRIBUTING.md
├── SECURITY.md
└── README.md
```

## Web application

```text
apps/web/
├── public/{branding,images,icons,animations,models,audio,fonts}/
├── src/
│   ├── app/                 # Next.js route groups and layouts
│   ├── features/            # Feature-first modules
│   ├── components/          # Shared UI, layout, navigation, assistant and media
│   ├── services/            # API/auth/realtime/storage adapters
│   ├── hooks/
│   ├── stores/
│   ├── schemas/
│   ├── types/
│   ├── lib/
│   ├── config/
│   ├── i18n/
│   ├── styles/
│   └── test/
├── e2e/
└── package.json
```

Feature modules include voice-companion, family-connect, pre-call-briefing, commitments, reminders, scam-shield, document-companion, family-memory, storyworld, family-activities, calendar, notifications, privacy and accessibility.

## API application

```text
apps/api/
├── app/
│   ├── main.py
│   ├── api/v1/              # Thin versioned HTTP routers
│   ├── core/                # Configuration, auth, DB, logging and middleware
│   ├── domain/              # Family, communication, memory, safety and other domains
│   ├── services/            # Use-case orchestration
│   ├── repositories/        # Persistence adapters
│   ├── models/
│   ├── schemas/
│   ├── integrations/        # Server-side provider adapters
│   ├── events/
│   └── utils/
├── tests/
└── pyproject.toml
```

## Other runtime boundaries
- `apps/voice-service`: session lifecycle, transport, audio, providers, interruption and monitoring.
- `apps/ml-worker`: queues, durable jobs, pipelines and worker monitoring.
- `agents`: one orchestrator plus specialist workflows; deterministic code handles simple CRUD/scheduling.
- `document-intelligence`: reusable secure document-processing pipeline.
- `ml`: model/dataset metadata, training, fine-tuning, inference and evaluation.
- `automation`: integration workflows and notification orchestration.

## Ownership
- Sanjit: `apps/web` and design-token collaboration.
- Ramaraju: `apps/api` and voice-service runtime foundation.
- Sanjay: `agents`, `ml`, `apps/ml-worker` and provider/model integration.
- Nikhil: `database`, `supabase` migrations/RLS and data integrity.
- Shared contracts require review from all affected owners.

## Architectural guardrails
1. This is a modular monorepo, not a microservice-per-feature design.
2. Create directories with a meaningful README or source file; avoid empty placeholder trees.
3. Keep exactly one canonical migration history: `supabase/migrations`.
4. Keep provider secrets server-side.
5. Enforce family/item permissions in backend and database, never only in the UI.
6. Use shared schemas/types to prevent contract drift.
7. Keep long-running jobs idempotent and observable.
8. Expand the tree as features are implemented; architecture changes require a reviewed ADR.
9. Do not commit real family data, credentials, model binaries or private datasets.
10. Keep feature status truthful: planned, mocked, implemented or verified.

## Workspace package policy
Use pnpm for the TypeScript workspace and a Python workspace/dependency manager for Python apps. Exact workspace membership and lockfile generation are completed during the foundation scaffold, after compatible package versions are verified.
