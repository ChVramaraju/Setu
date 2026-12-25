# Shared Packages

Shared packages are stable contracts and reusable foundations across Setu applications.

- `api-client/`: typed API client and transport/error conventions.
- `design-tokens/`: semantic design tokens and theme primitives.
- `shared-config/`: shared tooling configuration.
- `shared-schemas/`: canonical cross-boundary validation schemas.
- `shared-types/`: shared domain and event types.

## Governance
Changes affecting multiple workstreams require review from affected owners. Avoid duplicate schemas and hand-maintained generated types. Keep packages dependency-light and independently testable. Package names and build tooling will be finalised during architecture scaffolding.