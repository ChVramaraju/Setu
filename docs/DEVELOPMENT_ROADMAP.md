# Setu Development Roadmap

Roadmap stages are dependency-oriented. The team must adjust scope to hackathon time and provider access; a stage is complete only after acceptance checks.

## Stage 0 — Repository and product foundation
- Repository, branch workflow and documentation.
- Feature scope and architecture decisions.
- Environment templates, coding standards and CI plan.
**Exit:** team approves scope, ownership and contracts.

## Stage 1 — Workspace and platform foundation
- Monorepo workspace and app skeletons.
- Shared types/schemas/API client.
- Local Docker services and environment validation.
- Auth integration and family membership baseline.
**Exit:** reproducible local start, CI checks and permission tests.

## Stage 2 — Core family experience
- Home/Family/You navigation.
- Family profiles and membership.
- Text/voice message data model and basic family feed.
- Notifications foundation.
**Exit:** two authorised family members can exchange an update in a tested flow.

## Stage 3 — Voice companion
- User-controlled voice session.
- Saaras transcription and Bulbul synthesis after API validation.
- Transcript and text fallback.
- Session lifecycle and interruption where supported.
**Exit:** real end-to-end voice round trip with visible states and error recovery.

## Stage 4 — Memory, commitments and pre-call
- Candidate commitment extraction and confirmation.
- Reminder scheduling and task states.
- Permission-aware pre-call briefing with source links.
**Exit:** request-to-confirmation-to-reminder-to-briefing journey passes tests.

## Stage 5 — Safety and document intelligence
- Scam Shield signal analysis and calibrated explanation.
- Secure document upload, OCR, grounded summary/Q&A.
**Exit:** synthetic evaluation sets, access controls and uncertainty handling pass.

## Stage 6 — Memory Vault and StoryWorld
- Original audio preservation, transcript review and translation.
- Storyboard approval and illustrated motion-story MVP.
**Exit:** end-to-end story pipeline preserves original and consent metadata.

## Stage 7 — Family Fun and Care
- Activities, calendar, shared tasks and trusted-contact flows.
**Exit:** age/role permissions and user consent are verified.

## Stage 8 — Hardening and launch
- Security review, accessibility, performance, observability and deployment.
- Demo data reset and final documentation.
**Exit:** release checklist, working public demo and known limitations documented.

## Priority under tight delivery
Deliver fewer complete workflows rather than many non-functional screens. Select the minimum end-to-end experience after confirming judging criteria and provider access.