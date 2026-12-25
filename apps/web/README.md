# Setu Web Application

This application is the user-facing Setu experience.

## Planned foundation
- Next.js 16, React 19 and TypeScript 5
- Tailwind CSS v4, shadcn/ui, Radix UI and Lucide
- Zustand and TanStack Query
- React Hook Form and Zod
- next-intl
- Motion, GSAP and selectively Three.js / React Three Fiber

Versions and compatibility must be verified when the workspace is scaffolded.

## Feature boundaries
Organise UI by product capability, including:
- home
- family-connect
- voice-companion
- pre-call-briefing
- commitments
- scam-shield
- document-companion
- family-memory
- storyworld
- family-activities
- family-calendar
- notifications
- accessibility
- privacy

Shared primitives belong in the shared components/design-system layer; feature-specific UI stays with its feature.

## Application rules
1. Use the shared API client and shared schemas.
2. Keep authentication and authorisation enforced by the backend; hiding a button is not access control.
3. Microphone and location permissions must be explicit and visibly represented.
4. Never store provider API keys in frontend environment variables.
5. Do not claim persistent microphone operation after a browser tab closes or is suspended.
6. Every asynchronous view needs loading, empty, error and retry states.

## Expected checks
Vitest, React Testing Library, Playwright, axe-core, TypeScript and lint checks.
