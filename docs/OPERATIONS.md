# Operations and Observability

## Signals
- Request rate, latency and error rate by service/route.
- Voice session setup time, duration, disconnects and provider latency.
- Transcription/translation/synthesis success and failure.
- Background queue depth, age, retries and dead-letter count.
- Document/story processing duration and failure categories.
- Database health, connection pool pressure and storage usage.
- Provider usage/cost estimates and rate-limit events.

## Logging
Use structured logs with request/job/session correlation IDs. Redact tokens, secrets, OTPs, message bodies, document text, audio and unnecessary personal identifiers.

## Alerts
Define actionable alerts for elevated API errors, provider outage, queue backlog, storage failures, database saturation and repeated authentication/permission anomalies.

## Failure handling
- Bounded retries with backoff for transient failures.
- Idempotency for retried writes.
- Explicit terminal failure states.
- User-visible retry or fallback.
- Dead-letter review and safe replay process.

## Incident response
Document severity, owner, impact, containment, recovery, user communication and post-incident review. Rotate exposed credentials immediately and assess data exposure.

## Provider health
Track provider-specific availability, latency, model version and error classes. Avoid silently switching providers if it changes language quality, data handling or cost; disclose material fallback where appropriate.