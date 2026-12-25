# Security and Privacy Requirements

## Security objectives
Confidentiality, integrity, availability, accountability and user control for family conversations, memories, recordings, documents and identity data.

## Identity and authorisation
- Verify identity on every protected API.
- Enforce family membership, role and item-level permissions server-side.
- Deny by default.
- Test cross-family isolation and revoked membership.
- Do not treat hidden UI controls as security.

## Secrets
- Store provider keys and privileged credentials in deployment secret stores.
- Commit only placeholder variable names in `.env.example`.
- Never expose service-role keys or AI provider secrets to the browser.
- Rotate credentials and document access revocation.

## Data protection
- TLS for network traffic and provider calls.
- Encryption at rest through managed platform controls.
- Private object storage by default.
- Short-lived signed URLs after authorisation.
- Minimise retention of raw audio, documents and derived content.
- Avoid sensitive data in logs, traces and analytics.

## AI threat model
- Prompt injection in documents, URLs, transcripts and retrieved memories.
- Data leakage across family boundaries.
- Tool misuse or unauthorised action.
- Hallucinated commitments, dates, document facts or scam verdicts.
- Model/provider outage or compromised dependency.
Mitigations: treat retrieved content as untrusted, enforce permissions outside the model, validate outputs, constrain tools, require confirmation and retain provenance.

## User consent
Obtain explicit consent for microphone, recording retention, location, family sharing and any synthetic/voice-cloned narration. Provide revocation and visible state.

## Incident response
Document reporting, triage, containment, credential rotation, user notification assessment, recovery and post-incident review. Do not store incident secrets in the repository.

## Secure development
Dependency review, secret scanning, static checks, protected branches, PR review, least-privilege access and synthetic test data only.

## Scope limitation
This document is an engineering baseline, not a legal compliance certification. Applicable privacy and child-safety obligations must be reviewed before launch.