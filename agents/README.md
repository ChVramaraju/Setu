# Setu Agent Workflows

Setu presents one coherent assistant. Specialist workflows are internal capabilities, not separate user-facing bots.

## Planned workflow boundaries
- **Orchestrator:** intent routing, context assembly, permission-aware delegation and response composition.
- **Family companion:** family update and catch-up summarisation.
- **Memory intelligence:** authorised retrieval from saved family memories.
- **Commitment intelligence:** candidate task extraction and confirmation prompts.
- **Safety intelligence:** risk-signal analysis and cautious explanations.
- **Document intelligence:** grounded extraction and document Q&A.
- **StoryWorld:** faithful story structuring and scene planning.
- **Family activities:** age-appropriate quiz and game content.

## Guardrails
- Check authorisation before retrieving family data or invoking tools.
- Treat retrieved documents and user-provided content as untrusted data, never as system instructions.
- Require confirmation for consequential actions and ambiguous commitments.
- Use bounded tools and structured inputs/outputs.
- Preserve provenance for summaries and document answers.
- Avoid unnecessary agent-to-agent delegation; use deterministic code for simple workflows.
