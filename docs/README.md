# Setu Documentation Index

This directory is the project documentation source of truth. Read the documents in the order below before implementation.

## Product
1. [Product vision](PRODUCT_VISION.md) — problem, audience, principles and outcomes.
2. [Feature specification](FEATURE_SPECIFICATION.md) — complete planned feature catalogue and acceptance boundaries.
3. [User journeys](USER_JOURNEYS.md) — end-to-end journeys across family roles.
4. [UX and design system](UX_DESIGN_SYSTEM.md) — navigation, visual language and accessibility.

## Engineering
5. [Master technology stack](MASTER_TECH_STACK.md) — proposed dependencies and validation rules.
6. [System architecture](SYSTEM_ARCHITECTURE.md) — service boundaries, data flows and monorepo conventions.
7. [API contracts](API_CONTRACTS.md) — API domains, event conventions and compatibility rules.
8. [Database design](DATABASE_DESIGN.md) — entities, ownership and persistence constraints.
9. [Voice architecture](VOICE_ARCHITECTURE.md) — session lifecycle and audio pipeline.
10. [AI and Sarvam integration](AI_AND_SARVAM_INTEGRATION.md) — provider responsibilities and verification.
11. [Document intelligence](DOCUMENT_INTELLIGENCE.md) — secure ingestion and grounded document Q&A.
12. [StoryWorld specification](STORYWORLD_SPECIFICATION.md) — faithful story-to-media pipeline.
13. [Safety and Scam Shield](SAFETY_AND_SCAM_SHIELD.md) — risk analysis boundaries and user protection.
14. [Security and privacy](SECURITY_AND_PRIVACY.md) — threat model and privacy controls.
15. [Data lifecycle](DATA_LIFECYCLE.md) — consent, retention, export and deletion.

## Delivery
16. [Development roadmap](DEVELOPMENT_ROADMAP.md) — staged implementation and acceptance gates.
17. [Testing strategy](TESTING_STRATEGY.md) — unit, contract, integration, E2E and evaluation.
18. [Deployment and environments](DEPLOYMENT.md) — environment strategy and release approach.
19. [Operations and observability](OPERATIONS.md) — logging, metrics, incidents and provider health.
20. [Architecture decisions](decisions/README.md) — decision records and unresolved choices.

## Status vocabulary
- **Proposed:** intended design; not yet approved.
- **Approved:** reviewed and accepted for implementation.
- **In progress:** implementation underway.
- **Verified:** tested against documented acceptance criteria.
- **Deferred:** intentionally postponed with a reason.

A document describing a feature is not proof that the feature exists. Keep implementation status truthful.

## Additional governance and quality references
- [Branch workflow](BRANCH_WORKFLOW.md)
- [Project governance](PROJECT_GOVERNANCE.md)
- [AI evaluation plan](AI_EVALUATION_PLAN.md)
- [Release checklist](RELEASE_CHECKLIST.md)

## Directory guides
- [Applications](../apps/README.md)
- [Automation](../automation/README.md)
- [Document intelligence](../document-intelligence/README.md)
- [Infrastructure](../infrastructure/README.md)
- [Shared packages](../packages/README.md)
- [Cross-application tests](../tests/README.md)
