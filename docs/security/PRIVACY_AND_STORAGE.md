# Privacy & Storage

## Privacy-by-Default Architecture

- All `36` PostgreSQL tables deny by default via RLS.
- Private items (`visibility = 'private'`) remain accessible only to `owner_user_id` even inside the same family circle.
- No family recordings, documents, or conversations are sent to external model-training pipelines.
- **No privileged `service_role` key in production:** `SUPABASE_SERVICE_ROLE_KEY` is intentionally unset on both Vercel and Railway. Every database query and Storage upload/download/delete forwards the caller's verified JWT.

## Private Storage Buckets (`apps/api/app/integrations/storage.py`)

All 4 buckets are strictly private (`public = false`) with a `25 MiB` upload cap (`storage_max_upload_bytes = 26_214_400`):

- **`setu-memories`** — family photos & voice memory clips
- **`setu-voice`** — voice assets
- **`setu-documents`** — PDFs, scanned images, and uploaded text bills
- **`setu-storyworld`** — StoryWorld artwork & Bulbul WAV narration

### Path & Key Security (`is_private_family_object_key`)
Objects follow `<family_id_or_personal>/<owner_user_id>/<object_id>-<sanitized_name>`. Keys reject leading slashes, URLs, `data:` URIs, backslashes, `..` traversal segments, control characters, and mismatched family/owner UUIDs.

### Signed URL Lifecycle
- Downloads mint short-lived signed URLs (`60s–3600s`, default `300s`) via `create_signed_download_url_as_user()` under the caller's JWT.
- Deleting a memory, document, or story triggers Storage cleanup under the caller's JWT (`storageCleanup: "deleted"` or `"missing"`), with `POST /families/{family_id}/storage/cleanup-retry` supporting safe partial-failure retry.

## Data Minimization & Logging Hygiene

- **Scam Shield (`apps/api/app/domain/safety.py`):** `redact_sensitive_payload()` strips card-like numbers (`[REDACTED_NUMBER]`), OTP/PIN/CVV/MPIN/passcode values, and `4+` digit runs (`[REDACTED]`) **before** calling Sarvam 105B or persisting `submitted_excerpt`. Raw messages are stored only as `SHA-256` hashes.
- **Structured logs (`apps/api/app/core/logging.py`):** Log method, path, status, duration, and `requestId` only — never Authorization headers, cookies, OTPs, passwords, full documents, raw audio, or signed URL query strings.
- **Redis hygiene:** `narration_generation` never writes JWTs to Redis; ephemeral WAV audio expires automatically after `300s` and is deleted immediately on consumption.

## Consent, Export & Deletion

- `consent_records` tracks explicit consent (e.g., narrator consent is **enforced** by `worker.py` via `PermanentJobError("CONSENT_REQUIRED")` before synthesizing StoryWorld narration).
- `POST /api/v1/me/export-requests` and `POST /api/v1/me/deletion-requests` record user privacy requests in PostgreSQL (`YouWorkspace`).
- Voice cloning is **locked off** (`lockedCapabilities: ["whatsapp_notifications", "voice_calling", "voice_cloning"]`).
