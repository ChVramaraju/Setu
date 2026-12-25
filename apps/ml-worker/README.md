# Setu ML Worker

The ML worker runs asynchronous AI/ML tasks that should not block interactive API requests.

## Candidate jobs
- Long-form audio transcription and post-processing.
- Translation and transcript alignment.
- Commitment extraction from approved conversation content.
- Document classification and extraction orchestration.
- Embedding generation and indexing for authorised memories/documents.
- Story segmentation, scene metadata and narration preparation.
- Evaluation and batch inference tasks.

## Worker requirements
- Use durable jobs, retries with limits, idempotency and explicit terminal states.
- Do not put raw sensitive payloads into queue metadata or logs.
- Fetch source content through authorised service boundaries.
- Record provider/model/version and processing status.
- Make failures visible to the API and UI.
- Keep user-facing latency-sensitive voice streaming in the dedicated voice service.

Queue technology and worker concurrency will be finalised in the system architecture.
