# Setu UX and Design System

## Experience goal
A warm, premium, simple family companion. The visual experience should feel welcoming and trustworthy, not like an enterprise administration dashboard.

## Brand direction
- Warm ivory/cream surfaces.
- Deep burgundy or mulberry primary.
- Champagne gold accents.
- Muted plum and dusty rose supporting tones.
- Readable typography, calm spacing and generous touch targets.
- Rounded surfaces and restrained depth.

Exact colour tokens, type scale and component states are to be finalised in design tokens before implementation.

## Navigation
Four primary destinations:
- Home
- Family
- Memories
- You

The assistant is globally accessible. Scam Shield and Document Companion are contextual capabilities, not mandatory permanent navigation tabs.

## Assistant states
idle, listening, processing, speaking, interrupted, paused, reconnecting and error. Each state needs both visual and accessible text feedback.

## Accessibility
- WCAG 2.2 AA target for applicable flows.
- Keyboard navigation and visible focus.
- Screen-reader labels and announcements for session states.
- Text scaling and sufficient contrast.
- Reduced-motion preference.
- Touch targets suitable for older users.
- Voice is optional; every essential workflow has a text/control path.

## Motion and 3D
Use Motion for everyday transitions, GSAP for carefully choreographed sequences and Three.js/R3F only for meaningful signature experiences such as the assistant orb or StoryWorld. Provide reduced-motion and low-performance fallbacks. Avoid animation that blocks task completion.

## Content design
Use short, plain-language explanations. Avoid technical jargon and fear-inducing scam warnings. Clearly distinguish facts, suggestions, AI-generated content and uncertain results.