# Setu Agent Workflows & Sarvam Adapters

Setu presents **one coherent companion**. Specialist workflows operate internally behind `SetuSupervisor` rather than as separate user-facing bots.

## Implemented Runtime Components
- **Production supervisor:** `apps/api/app/integrations/orchestrator.py` (`SetuSupervisor`) routes turns across 6 internal specialists:
  - `general_companion`
  - `scam_shield`
  - `document_companion`
  - `storyworld`
  - `memory_commitment`
  - `reminder_briefing`
- **Production Sarvam adapter:** `apps/api/app/integrations/sarvam.py` (`saaras:v4`, `bulbul:v4-flash`, `mayura:v1`, `sarvam-translate:v1`, `sarvam-105b`, `sarvam-105b-conversations`, `sarvam-vision`).
- **Standalone reusable Sarvam client in this directory:** `agents/sarvam/client.py` (verified by `agents/tests/test_sarvam_adapters.py` — `10/10` passing).

*(Other subdirectories in `agents/` currently hold README boundary specs for planned standalone workflow extractions.)*

## Guardrails
- Check authorization before retrieving family data or invoking tools.
- Wrap retrieved documents, URLs, transcripts, and family context in `<untrusted_context>` as data — never instructions.
- Require explicit confirmation for consequential actions and ambiguous commitments (`requiresConfirmation: true`).
- Redact sensitive digits (OTP/PIN/CVV/card numbers) before external model calls or persistence.
- Preserve honest fallback labeling whenever live providers are unavailable.

## Documentation Links
- [Root README](../README.md) · [AI Architecture](../docs/architecture/AI_ARCHITECTURE.md) · [Sarvam AI Integration](../docs/integrations/SARVAM_AI.md) · [Testing](../docs/development/TESTING.md)
