# AI Evaluation Plan

## Purpose
Prevent model demos from being mistaken for reliable product behaviour.

## Evaluation dimensions
- Speech recognition: word/character error by language, accent and noise condition.
- Translation: semantic fidelity, named entities, tone and cultural terms.
- Speech synthesis: intelligibility, pronunciation, latency and user preference.
- Commitment extraction: task/owner/time precision and ambiguity handling.
- Pre-call briefing: factual grounding, omission, stale-data handling and permissions.
- Scam Shield: false positives, false negatives, calibration and safe guidance.
- Document understanding: OCR/field accuracy, evidence grounding and hallucination.
- StoryWorld: transcript fidelity, scene coverage and no silent plot changes.

## Dataset governance
Use synthetic, public/licensed or explicitly consented data. Document provenance, licence, language distribution, limitations and retention. Exclude private family data by default.

## Release gates
Record provider/model/version, dataset version, metric results, human review and known limitations. Set thresholds after baseline measurement; do not invent benchmark scores. Re-run regression evaluations after provider/model/prompt changes.