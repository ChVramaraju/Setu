# AI / ML Workstream — Sanjay

**Branch:** `sanjay/ai-ml`  
**Owner:** Sanjay  
**Integration target:** `develop`  
**Areas:** `agents`, `ml`, `apps/ml-worker`, AI provider adapters (in coordination with backend)

## Mission
Deliver reliable, evaluated AI capabilities for Setu, with genuine Sarvam product integrations and clearly bounded model behaviour.

## Ownership
- Sarvam API experiments, adapters and integration evidence.
- Speech, translation, language and reasoning workflows.
- Central assistant orchestration and specialist workflow definitions.
- Commitment extraction and structured output evaluation.
- Scam-risk signal extraction and calibrated explanations.
- Document understanding model evaluation in coordination with backend.
- StoryWorld story segmentation and narration workflow.
- ML datasets, training scripts, evaluation and model cards where justified.
- Background inference jobs and provider/model observability.

## Required practices
- Verify current provider APIs, model IDs, limits, pricing and access.
- Keep credentials in server-side secrets; never commit keys.
- Use structured schemas and validate all model output.
- Treat user text, documents, URLs and retrieved content as untrusted input.
- Evaluate accuracy, latency, failure modes and language coverage.
- Communicate uncertainty; do not present model output as a definitive fraud or medical verdict.
- Preserve original story audio/transcript and label generated extensions.
- Do not claim a model is fine-tuned or integrated without reproducible evidence.

## Coordination contracts
Agree provider adapter interfaces with Ramaraju, UI streaming/event contracts with Sanjith and data retention/metadata with Nikhil.

## Pull request checklist
- [ ] Real provider/model behaviour is demonstrated or explicitly marked mock.
- [ ] Evaluation examples and known limitations are documented.
- [ ] Structured outputs validate against agreed schemas.
- [ ] Secrets and private training data are excluded.
- [ ] PR targets `develop`, not `main`.
