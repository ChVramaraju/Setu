# Portals & Features Reference

Every route listed below maps directly to a file in `apps/web/src/app/`. No unimplemented routes are listed.

## Public & Authentication Surfaces (`7` pages + `9` route handlers)

| Route | Purpose | What User Sees / Does | Backend / External Touchpoints | Status |
| --- | --- | --- | --- | :---: |
| `/` | Brand Intro | Midnight Embrace bridge canvas, particles, Web Audio score, transitions to `/landing` | Static assets (`bridge-silhouettes-mask.png`, `setu-intro-score.wav`) | **Prod-Verified** |
| `/landing` | Marketing Landing | Hero, Emotional Story, Generations switcher, Meet Setu, StoryWorld preview, Capabilities, Trust, CTA | Static assets (`apps/web/public/images/landing/*`) | **Prod-Verified** |
| `/login` | Sign In | Google OAuth button, email/password form, show/hide password, forgot-password link | `POST /api/auth/login`, `GET /api/auth/google` | **Prod-Live** |
| `/signup` | Registration | Full name, email, password strength meter, confirm password, terms checkbox | `POST /api/auth/signup` | **Prod-Live** (email confirm requires Resend) |
| `/forgot-password` | Recovery Request | Email input with validation | `POST /api/auth/forgot-password` | **UI Live** (email requires Resend) |
| `/reset-password` | Password Reset | New password form after `token_hash` callback | `POST /api/auth/reset-password` | **UI Live** |
| `/enter` | Post-Auth Gate | Resolves session and redirects to `/app` or `/login` | `getServerSession()` | **Prod-Live** |
| `/auth/callback` | Auth Callback | Exchanges PKCE `code` or verifies `token_hash` + `type`, sets `HttpOnly` cookies | Supabase `/auth/v1/token`, `/verify` | **Prod-Configured** |

## Authenticated Customer Portal (`11` routes under `/app/*`)

| Route | Component | User Actions | Backend APIs | DB Tables / Buckets | AI Services | Status |
| --- | --- | --- | --- | --- | --- | :---: |
| `/app` | `HomeWorkspace` | Family overview, upcoming items, Pre-Call Briefing card, quick launchers, `Talk to Setu` | `/families`, `/briefing`, `/notifications`, `/assistant/*` | `families`, `commitments`, `reminders`, `family_events`, `notifications` | `sarvam-105b-conversations`, `bulbul:v4-flash` | **Prod-Verified** |
| `/app/family` | `FamilyWorkspace`, `FamilyConstellation` | View circle constellation, create/edit family (admin), send/resend/revoke invites, accept/decline own invites, post updates | `/families/*`, `/me/invitations*`, `/relationships` | `families`, `family_memberships`, `family_invitations`, `family_relationships`, `messages` | `mayura:v1` (wired) | **Prod-Verified** |
| `/app/invite/[token]` | `InviteAcceptView` | Accept token-based invitation link | `POST /api/v1/invitations/accept` | `family_invitations`, `family_memberships` | None | **Implemented** |
| `/app/memories` | `MemoriesWorkspace` | Search/filter memories, keep original + translation, inline edit, record/upload voice clip, lazy signed playback, delete | `/families/{id}/memories*`, `/audio`, `/audio-url` | `memories`, `memory_assets`, `setu-memories` | None (preserves original) | **Local E2E Verified** (Prod GET `200`) |
| `/app/storyworld` | `StoryWorldWorkspace` | Create consented story, process transcript/translation/scenes, retry Bulbul narration, play storybook, delete | `/stories*`, `/process`, `/jobs`, `/jobs/{step}/retry`, `/narration-audio` | `stories`, `story_scenes`, `story_processing_jobs`, `setu-storyworld` | `saaras:v4`, `mayura:v1`, `sarvam-105b`, `bulbul:v4-flash` | **Prod-Verified** *(motion-illustrated fallback)* |
| `/app/documents` | `DocumentsWorkspace` | Upload PDF/image or paste text, retry Vision OCR, inspect dates/amounts/clauses, compare docs, ask localized Q&A, signed download, delete | `/documents*`, `/extract-file`, `/ocr-job`, `/compare`, `/ask`, `/download-url` | `documents`, `document_extraction_jobs`, `document_extractions`, `document_questions`, `setu-documents` | `sarvam-105b`, `sarvam-vision`, `pypdf` | **Prod-Verified** (text); Vision *Not Prod-Verified* |
| `/app/safety` | `SafetyWorkspace` | Analyze suspicious SMS/URL, inspect redacted excerpt & indicators, share with trusted contact, delete history | `/safety/analyze`, `/history`, `/analyses/{id}`, `/share` | `safety_analyses`, `trusted_contact_shares` | `sarvam-105b` + heuristics | **Prod-Verified** |
| `/app/care` | `CareWorkspace` | Create/reschedule/cancel commitments, manage family events, create/delete/deliver in-app reminders | `/commitments*`, `/reminders*`, `/events*` | `commitments`, `commitment_events`, `reminders`, `family_events`, `notifications` | None (deterministic) | **Prod-Verified** (CRUD) |
| `/app/briefing` | `BriefingWorkspace` | View Pre-Call Briefing, listen via Bulbul TTS (w/ browser fallback) | `GET /families/{id}/briefing`, `POST /assistant/tts/stream` | `commitments`, `reminders`, `family_events`, `stories`, `messages` | `bulbul:v4-flash` | **Prod-Loaded** |
| `/app/fun` | `FunWorkspace` | Explore quizzes, memory games, and prompts | `GET /api/v1/fun/activities` | Curated library | None | **API Live** |
| `/app/you` | `YouWorkspace` | Update display name, language, theme, large text, simplified mode, consents, trusted contacts, export/deletion requests, sign out | `/me/profile`, `/me/privacy`, `/me/consents/*`, `/me/trusted-contacts*`, `/me/{export,deletion}-requests` | `profiles`, `user_preferences`, `consent_records`, `trusted_contacts`, `privacy_export_requests`, `deletion_requests` | None | **API Live** |

## Isolated Demo Sandbox (`11` routes under `/demo/*`)

`/demo`, `/demo/family`, `/demo/memories`, `/demo/storyworld`, `/demo/documents`, `/demo/safety`, `/demo/care`, `/demo/briefing`, `/demo/fun`, `/demo/you`, and `/demo/invite/[token]` mirror the entire portal experience using strictly browser-local sample data (`apps/web/src/lib/portal/demo-data.ts`) with **zero access to production APIs, Supabase, or real family records**.
