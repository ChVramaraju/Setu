# Automation

Owns scheduled and event-driven integration workflows.

## Responsibilities
- Reminder scheduling triggers and delivery coordination.
- Notification routing and retry policy.
- Approved n8n workflow definitions/exports where appropriate.
- External integration adapters and webhook verification.
- Workflow documentation, ownership and operational runbooks.

## Boundaries
Application-owned durable jobs should use the selected backend queue (e.g. ARQ/Redis) where appropriate. n8n is for integrations/orchestration that benefit from visual workflows; do not create duplicate schedulers. Validate webhook signatures, idempotency and permissions. Never place secrets or sensitive family content in exported workflow files.