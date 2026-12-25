# AI and Sarvam Integration Plan

## Provider strategy
Sarvam is a core provider for Setu. Provider calls must be isolated behind backend adapters so the product can handle API changes, outages and evaluation.

## Planned product mapping
| Product | Planned responsibility | Verification required |
|---|---|---|
| Saaras | Speech recognition/transcription for live voice, voice messages and stories | Current endpoint, streaming/batch support, formats, languages, limits |
| Mayura | Translation of family messages, document explanations and stories | Current model/API, supported language pairs, quality and limits |
| Bulbul | Spoken assistant responses, reminders and narration | Current endpoint, voice options, streaming and usage limits |
| Sarvam 105B | Reasoning, intent understanding and structured assistant workflows | Current model identifier, context/structured output support, rate limits |
| Sarvam Vision | Image/document understanding where available | Current product availability, input formats and task fit |

Do not infer product capabilities from names. Check official docs and perform real API tests before implementation.

## Integration architecture
- Backend-only credentials and provider adapters.
- Normalised request/response schemas.
- Explicit provider/model/version metadata.
- Timeouts, bounded retries, rate limiting and error mapping.
- Usage/cost/latency monitoring without sensitive content logging.
- Test doubles for unit tests; real API smoke tests in a controlled environment.
- Fallback behaviour must be visible and documented.

## Central orchestration
One assistant orchestrator handles intent routing, context assembly, permission checks and response composition. Specialist workflows should be bounded and tool-limited. Deterministic code is preferred for simple scheduling and CRUD operations.

## AI safety
- Treat user content, documents, URLs and retrieved memories as untrusted.
- Keep system instructions separate from retrieved data.
- Validate structured outputs against schemas.
- Require confirmation for consequential actions.
- Preserve evidence/provenance for document answers and briefings.
- Use calibrated language for safety analysis.
- Do not allow models to directly bypass permission checks or write arbitrary database records.

## ML evaluation
For each model/workflow record:
- Intended task and non-goals.
- Model/provider/version and licence.
- Supported languages and known limitations.
- Dataset provenance and consent status.
- Accuracy/quality metrics and human review.
- Latency, cost and failure rate.
- Regression set and release acceptance criteria.

## Additional tools
Evaluate voice agents, content tooling and other provider products only when they solve a defined Setu workflow. Voice cloning is excluded by default; any future use requires explicit informed consent, proof of rights and visible synthetic-voice labelling.

## References
Official documentation: https://docs.sarvam.ai/  
Record the documentation URL and date of validation in each integration implementation PR.