# Frontend Workstream — Sanjith

**Branch:** `sanjit/frontend`  
**Owner:** Sanjith  
**Integration target:** `develop`  
**Application:** `apps/web`

## Mission
Build Setu's responsive, accessible, premium user experience. The frontend must make a complex family-support system feel simple and welcoming.

## Ownership
- Next.js application structure, routing, layouts and providers.
- Home, Family, Memories and You destinations.
- Universal assistant orb and voice/text interaction UI.
- Family Connect, Pre-Call Briefing and commitment interfaces.
- Scam Shield and Document Companion user journeys.
- Family Memory Vault and StoryWorld experiences.
- Family Fun and Care interfaces.
- Accessibility, internationalisation, responsive behaviour and design system implementation.
- Frontend unit, component, accessibility and end-to-end tests.

## Required practices
- Use TypeScript strict mode, shared schemas and the shared API client.
- Do not duplicate backend business rules in the browser.
- Do not expose secrets or call privileged provider APIs directly from the client.
- Treat all family data as permission-scoped.
- Include loading, empty, error, retry and success states.
- Support keyboard navigation, screen readers, reduced motion and mobile layouts.
- Use mock data only when clearly marked and replace it before claiming a workflow is live.

## Coordination contracts
Coordinate with Ramaraju on API request/response contracts, Nikhil on data semantics and permissions, and Sanjay on AI/voice event payloads. Raise contract changes before implementing against assumptions.

## Pull request checklist
- [ ] Scope is limited to frontend ownership or an agreed shared change.
- [ ] API contracts and shared schemas are used.
- [ ] Responsive and accessible states are covered.
- [ ] Tests and lint/type checks pass.
- [ ] No secrets, real personal data or unlabelled mock behaviour are included.
- [ ] PR targets `develop`, not `main`.
