# Setu

> **Every generation. Every connection. Every memory.**

Setu is an AI-powered family companion designed to help families stay connected across generations through natural voice conversations, shared memories, practical care, digital safety and meaningful experiences.

Setu aims to make everyday technology feel more human and accessible—especially for people who are less comfortable navigating complex apps. A family should be able to talk to Setu, ask for help, preserve a story, understand a suspicious message or remember an important promise through one coherent companion.

**Project status:** Foundation and product specification  
**Repository:** [ChVramaraju/Setu](https://github.com/ChVramaraju/Setu)  
**Hackathon:** Sarvam Year-End Hackathon 2026 · Track 06 — Call Family More

---

## Contents

- [Why Setu](#why-setu)
- [Product principles](#product-principles)
- [Who Setu serves](#who-setu-serves)
- [Product experience](#product-experience)
- [Feature catalogue](#feature-catalogue)
- [Voice and multilingual AI](#voice-and-multilingual-ai)
- [Sarvam integration strategy](#sarvam-integration-strategy)
- [Experience and navigation](#experience-and-navigation)
- [Privacy, safety and accessibility](#privacy-safety-and-accessibility)
- [Technology direction](#technology-direction)
- [System architecture direction](#system-architecture-direction)
- [Team and responsibilities](#team-and-responsibilities)
- [Development principles](#development-principles)
- [Project documentation](#project-documentation)
- [Development status](#development-status)

## Why Setu

Families often use several disconnected tools for calls, messages, reminders, documents, photos and entertainment. Older family members may find these tools difficult to operate, while younger members may struggle to stay aware of family needs, commitments and stories.

Setu brings these interactions into one family-aware companion. It is intended to help people:
- Have natural conversations in the languages they are comfortable speaking.
- Stay up to date with family messages and important events.
- Remember promises, requests, appointments and follow-ups.
- Recognise common digital-safety risks and understand what to do next.
- Make important documents easier to understand.
- Preserve elders' stories, voices, recipes and traditions.
- Create enjoyable experiences across generations.

Setu supports family communication; it does not replace personal relationships, professional advice or emergency services.

## Product principles

1. **One companion, many capabilities.** People interact with Setu as one coherent assistant. Specialist workflows operate behind the scenes.
2. **Voice-first, not voice-only.** Speech is a natural primary interaction, with text and accessible controls always available.
3. **Designed across generations.** Clear language, large readable controls, simple paths and progressive disclosure.
4. **Useful in everyday life.** Reminders, messages, briefings and document explanations should solve real family needs.
5. **Respectful of language and culture.** Preserve original-language content and meaning; make translations available without erasing the source.
6. **Trust before automation.** Show what Setu is doing, request permission for sensitive actions and communicate uncertainty.
7. **Build verifiably.** A feature is not complete because a screen exists; its workflow must function and be tested.

## Who Setu serves

- **Grandparents and elders:** voice conversations, family updates, document explanations, safety guidance and story preservation.
- **Parents and caregivers:** family coordination, reminders, appointments, safety support and shared responsibilities.
- **Young adults:** family catch-ups, commitments, pre-call briefings, translated messages and practical assistance.
- **Children and younger family members:** age-appropriate stories, quizzes and family activities, with appropriate guardian controls.

Family roles and permissions will determine which information and actions each member can access.

## Product experience

Setu is organised around four simple destinations:
- **Home:** assistant access, family updates, upcoming reminders, pending commitments and useful suggestions.
- **Family:** family conversations, voice messages, shared updates, events and coordination.
- **Memories:** saved stories, recordings, recipes, traditions, timelines and StoryWorld creations.
- **You:** personal preferences, language, accessibility, privacy, consent and account settings.

A global Setu assistant is available throughout the major application experiences. Scam Shield and Document Companion can be launched contextually or by asking the assistant, instead of adding many permanent navigation destinations.

## Feature catalogue

The following is the intended product feature scope. Individual capabilities will be prioritised and marked as planned, in progress, verified or deferred in the feature specification and roadmap. Listing a capability here does not claim it has already been implemented.

### 1. Universal Setu Voice Companion

A single, context-aware assistant for voice and text interactions.
- User-initiated live conversation sessions that remain active until the user ends or pauses them, subject to browser/device lifecycle and permissions.
- Push-to-talk as an alternative to an active conversation.
- Live speech transcription and readable conversation history.
- Spoken assistant replies and text responses.
- Natural turn-taking, interruption/barge-in where supported, pause, mute, repeat and end controls.
- Language selection, automatic language detection where supported, and manual language override.
- Switch between voice and text without losing conversation context.
- Compact assistant orb and expanded conversation experience.
- Clear idle, listening, processing, speaking, paused and error states.
- Context-aware responses based only on information the current user is authorised to access.
- One central orchestrator that routes requests to the appropriate Setu capability.
- Visible microphone state and explicit user control; no covert listening.

### 2. Family Connect and Family Communication

Tools that make it easier for family members to stay in touch.
- Family groups and member profiles with role-aware permissions.
- Voice and text messages.
- Speech-to-text transcription for voice messages.
- Translation of messages between supported languages.
- Playback of original voice messages.
- Family updates and catch-up summaries.
- Family announcements and user-approved broadcasts.
- Family timeline and recent activity.
- Birthdays, anniversaries and important family events.
- Message status and notification preferences.
- Search and retrieval of authorised family conversations.

### 3. Family Memory and Commitment Engine

A practical system for remembering what family members ask, promise and need to do.
- Capture commitments from voice or text conversations.
- Extract the task, person responsible, due date and relevant context when available.
- Ask for confirmation when an extracted commitment is ambiguous.
- Track pending, completed, postponed and cancelled commitments.
- Natural-language reminder creation.
- Recurring reminders and scheduled follow-ups.
- Contextual reminders based on user-approved time or event information.
- Shared family tasks and ownership.
- Appointments, travel preparations and household requests.
- Completion updates and acknowledgement.
- Optional location-triggered reminders only with explicit permission and supported device capabilities.

**Example:** A parent says, “Please bring vegetables after college.” Setu can ask or infer a proposed reminder, confirm the commitment and remind the responsible family member at the appropriate time. It can then show the pending request in a later family catch-up.

### 4. Pre-Call Briefing

A signature Setu experience that helps someone make a more thoughtful family call.

When a user asks, “Setu, anything important before I call home?”, Setu can prepare a concise briefing containing:
- Pending family requests and promises.
- Unheard voice messages and important updates.
- Recent family events and relevant changes.
- Upcoming birthdays, appointments and travel plans.
- Follow-ups from previous conversations.
- Suggested questions and conversation starters.
- Important reminders the user may want to discuss.

Briefings must respect family permissions, source freshness and user privacy. Setu should distinguish confirmed facts from suggestions and should not invent family events or commitments.

### 5. Setu Safety — Scam Shield

A family-oriented digital-safety companion that helps people assess suspicious communications.
- Analyse user-submitted SMS messages, links, screenshots and message text.
- Identify common patterns in bank, KYC, insurance, account-blocking and impersonation scams.
- Highlight urgency, threats, suspicious links, requests for OTPs/PINs and unusual payment instructions.
- Explain why something may be risky in simple language and, where supported, the person's preferred language.
- Provide safe next steps, such as independently contacting an organisation through its official channel.
- Allow a user to share an incident summary with a designated trusted family member, with permission.
- Allow the trusted member to respond with guidance.
- Keep a user-accessible incident history and digital-safety learning resources.

Setu must communicate uncertainty. An AI classification is not a definitive fraud verdict. Setu must never ask users to disclose OTPs, passwords, PINs or full payment credentials.

### 6. Smart Document Companion

A voice-friendly way to understand documents.
- Upload supported PDFs and images.
- Extract text and document structure using OCR and document-processing pipelines.
- Classify supported document types, such as medical reports, prescriptions, insurance documents, bank or pension documents and utility bills.
- Explain document contents in plain language.
- Translate explanations into supported languages.
- Identify visible dates, amounts, names and deadlines.
- Summarise documents and answer questions grounded in extracted content.
- Compare multiple documents where appropriate.
- Prepare questions a user may wish to ask a qualified professional.
- Save documents and summaries in a permission-controlled family vault.

Setu is not a medical diagnostic system and does not replace qualified medical, legal or financial advice. Extraction errors and missing information must be disclosed.

### 7. Family Memory Vault

A private, searchable home for meaningful family memories.
- Record or upload family audio stories.
- Preserve original audio recordings.
- Transcribe stories in the original language where supported.
- Translate transcripts while retaining the original.
- Save family recipes, traditions, anecdotes and historical memories.
- Organise memories into people, topics, dates and collections.
- Create family timelines and memory highlights.
- Search and ask questions about saved, authorised memories.
- Control who can view, contribute to or share each memory.
- Export or delete memories according to privacy controls.

### 8. StoryWorld

Turn an elder's spoken story into an accessible, illustrated storytelling experience.
- Capture a grandparent's original story recording.
- Preserve the original audio.
- Transcribe and translate the story.
- Organise the story into a sequence of scenes.
- Generate or select suitable illustrations for those scenes.
- Create a narrated, subtitled motion-story or illustrated video.
- Offer a readable story and illustrated storybook version.
- Save creations in the family story library.
- Support family playback and questions about the story.

StoryWorld must preserve the storyteller's meaning. It must not silently invent a new ending, moral or event. Any AI-imagined extension must be clearly labelled. Synthetic or cloned narration requires explicit consent and clear labelling. Video rendering may use external visual-generation and media-processing tools; a Sarvam speech or language API must not be represented as a video generator.

### 9. Family Fun and Care

Shared activities and practical family coordination.
- Family quizzes and trivia.
- Regional-language quizzes.
- Guess Who and family-memory games.
- Voice-led storytelling games.
- Age-appropriate activities for children.
- AI game-host assistance.
- Birthday and celebration reminders.
- Family highlights and recap experiences.
- Shared family calendar.
- Appointments and travel reminders.
- Household tasks and responsibilities.
- Bill and payment reminders.
- Trusted contacts and user-approved emergency assistance workflows.
- Optional location sharing initiated with explicit consent.

Setu does not replace emergency services and must not claim automatic emergency detection unless a separately verified capability exists.

### 10. Accessibility, Personalisation and Privacy

Cross-cutting capabilities that make Setu usable and trustworthy.
- Adjustable text size and readable layouts.
- Simplified interaction mode.
- Keyboard and screen-reader accessibility.
- Reduced-motion support.
- Language and voice preferences.
- Theme preferences.
- Family roles and permissions.
- Guardian-managed child access and age-appropriate controls.
- Explicit consent for microphone, location and sensitive sharing.
- Visible microphone and recording status.
- Privacy settings, data export and deletion workflows.
- Clear error, retry and offline/unavailable states.
- User control over notifications and reminders.

## Voice and multilingual AI

Setu is intended to support natural multilingual family interactions. The exact language list and model capabilities will be validated against current provider support and tested with real examples.

The voice pipeline is expected to include:
1. User-controlled microphone capture.
2. Audio transport and session management.
3. Speech recognition and transcription.
4. Language identification or user-selected language.
5. Intent understanding and context retrieval.
6. Permission checks and workflow execution.
7. Response generation.
8. Translation when required.
9. Speech synthesis and playback.
10. Transcript and conversation-state updates.

Voice sessions must have clear lifecycle handling. Background jobs may continue after navigation, but the application must not claim that a browser microphone session continues after the user closes or suspends the experience.

## Sarvam integration strategy

Sarvam is a core technology partner for Setu. The planned integrations are:

| Sarvam product | Intended Setu use |
|---|---|
| Saaras | Speech recognition, voice-message transcription and spoken-story transcription |
| Mayura | Translation of family messages, document explanations and stories |
| Bulbul | Spoken assistant responses, reminders and story narration |
| Sarvam 105B | Reasoning, assistant orchestration, family briefings and structured understanding |
| Sarvam Vision | Document and image understanding, subject to verified API capabilities |

Additional Sarvam offerings may be evaluated for voice agents, structured safety support and content workflows.

Integration rules:
- Validate current API documentation, model identifiers, authentication, rate limits, pricing and access before implementation.
- Keep provider calls behind backend integration adapters.
- Store secrets only in server-side environment variables.
- Test real requests and capture reproducible evidence.
- Record provider failures, latency and fallback behaviour.
- Never claim a product is integrated solely because its name appears in code or documentation.
- Do not assume a speech or language product generates video.

Official documentation: [Sarvam AI Docs](https://docs.sarvam.ai/).

## Experience and navigation

The intended design direction is warm, welcoming, premium and accessible—not an enterprise dashboard.
- Warm ivory and cream surfaces.
- Deep burgundy or mulberry as the primary brand colour.
- Champagne-gold accents, supported by muted plum and dusty rose.
- Clear, readable typography and generously sized touch targets.
- Rounded, calm visual surfaces with restrained depth.
- A signature expressive assistant orb with distinct interaction states.
- Purposeful transitions and storytelling animations.
- Mobile-first layouts and responsive tablet/desktop experiences.
- Reduced-motion support and performance-conscious visual effects.

Animation and 3D technologies will be used only where they add meaningful value. The interface must remain usable if advanced visual effects are unavailable.

## Privacy, safety and accessibility

Family information is sensitive. The product must be designed around data minimisation, consent and access control.
- Authenticate family members and enforce role-based authorisation.
- Apply database-level access policies where supported.
- Treat recordings, transcripts, documents and memories as private by default.
- Obtain explicit permission before sensitive sharing or location access.
- Make recording and microphone state visible.
- Protect provider credentials and user data.
- Validate uploaded files and restrict processing to supported formats and sizes.
- Defend AI workflows against prompt injection and untrusted document instructions.
- Maintain auditability for sensitive actions.
- Provide clear retention, export and deletion policies.
- Do not use family content for model training without a separate, informed and explicit permission process.
- Provide accessible alternatives to voice-only interactions.

## Technology direction

The following is the intended starting point, adapted from the team's established NaviSuRe engineering stack. It is subject to compatibility checks and a final architecture decision before implementation.

### Web application
- Next.js 16
- React 19
- TypeScript 5
- Tailwind CSS v4
- shadcn/ui and Radix UI
- Lucide React
- Three.js, React Three Fiber and Drei
- GSAP and Motion
- Zustand
- TanStack Query
- React Hook Form and Zod
- next-intl

### Backend and services
- Python 3.13
- FastAPI and Uvicorn
- Pydantic
- asyncpg and HTTPX
- PostgreSQL
- Redis and ARQ for background work
- Supabase Auth, Storage and Row Level Security where appropriate

### AI and orchestration
- Sarvam AI APIs
- LangGraph for explicitly justified multi-step workflows
- Google Gemini as an additional model option where useful
- Hugging Face ecosystem for selected models and evaluation
- Retrieval-augmented generation where grounded family or document knowledge is required
- Prompt-injection protection and structured output validation

### Document and media processing
- PyMuPDF
- OCR using a validated OCR engine
- ONNX Runtime where suitable
- Embeddings and pgvector for authorised retrieval
- FFmpeg or equivalent media-processing tools for StoryWorld rendering

### Automation and operations
- n8n for selected integrations and workflows
- ARQ and Redis for application background jobs
- Docker and Docker Compose
- GitHub Actions
- Vercel for the web application and an appropriate backend hosting provider
- Supabase Cloud where selected
- Resend for transactional email if needed

### Quality
- Vitest
- React Testing Library
- Playwright
- axe-core
- Pytest
- Ruff
- Mypy

Technology choices are not a commitment to use every library. Each dependency must have a clear responsibility, compatibility and operational justification.

## System architecture direction

Setu will follow a monorepo approach based on the team's NaviSuRe structure:
- `apps/web` — user-facing application.
- `apps/api` — application API and domain services.
- `apps/ml-worker` — asynchronous model and processing jobs.
- `apps/voice-service` — real-time voice-session processing.
- `agents` — central orchestration and specialist AI workflows.
- `automation` — scheduled and event-driven workflows.
- `database` — application database assets.
- `document-intelligence` — document ingestion and understanding.
- `infrastructure` — deployment, monitoring and security configuration.
- `ml` — model assets, training and evaluation.
- `packages` — shared schemas, types, API client and design tokens.
- `supabase` — Supabase project configuration and platform migrations.
- `tests` — cross-application tests.
- `docs` — product and engineering documentation.

The detailed directory tree and ownership boundaries will be recorded in `docs/SYSTEM_ARCHITECTURE.md` before implementation begins.

## Team and responsibilities

| Responsibility | Owner |
|---|---|
| Backend architecture, API and service integration | Pandu / Ramaraju |
| Frontend application and user experience | Sanjith |
| Database design, migrations and data integrity | Nikhil |
| AI/ML workflows and Sarvam integrations | Sanjay |

The team will work through feature branches and pull requests. `develop` is the integration branch and `main` is the stable release branch. No direct feature development should be pushed to `main`.

## Development principles

- Establish product requirements and API contracts before parallel implementation.
- Build end-to-end, testable vertical slices.
- Keep the user experience simple while the backend handles complexity.
- Prioritise a reliable core voice and family workflow over disconnected demos.
- Do not expose unfinished or simulated capabilities as live features.
- Add observability and error handling to external integrations.
- Review privacy and security implications for each feature.
- Maintain automated tests and a reproducible local development environment.
- Document architectural decisions that affect multiple team members.

## Project documentation

The following documentation set will act as the project's source of truth:

| Document | Purpose |
|---|---|
| `README.md` | Project overview and entry point |
| `docs/PRODUCT_VISION.md` | Product vision, audiences and principles |
| `docs/FEATURE_SPECIFICATION.md` | Full feature scope and workflows |
| `docs/MASTER_TECH_STACK.md` | Approved technology stack |
| `docs/SYSTEM_ARCHITECTURE.md` | Services, boundaries and data flows |
| `docs/AI_AND_SARVAM_INTEGRATION.md` | Models, providers and AI workflows |
| `docs/DATABASE_DESIGN.md` | Data model, access and retention |
| `docs/SECURITY_AND_PRIVACY.md` | Threat model, privacy and security controls |
| `docs/DEVELOPMENT_ROADMAP.md` | Stages, priorities and acceptance criteria |
| `CONTRIBUTING.md` | Branch, review and collaboration workflow |
| `AGENTS.md` | Repository-wide coding-agent instructions |
| `.env.example` | Documented environment-variable names without secrets |

## Development status

Setu's repository has been created. The project is currently in its foundation and specification stage.

| Area | Status |
|---|---|
| GitHub repository | Created |
| Product direction | Established; specification review pending |
| Feature catalogue | Documented here; detailed specification pending |
| Technology stack | Proposed; validation pending |
| Detailed architecture | Pending |
| Application implementation | Not started |
| Sarvam API integrations | Not yet verified |
| Deployment | Not started |

## Naming

**Setu** means a bridge. The product is named for the connection it aims to create between generations, languages and everyday family life.

---

*Setu is being developed for the Sarvam Year-End Hackathon 2026. Features and integrations described as planned are product intentions, not claims of completed implementation.*

## Engineering documentation

The complete product and engineering documentation index is maintained in [docs/README.md](docs/README.md). Start with:

- [Product vision](docs/PRODUCT_VISION.md)
- [Complete feature specification](docs/FEATURE_SPECIFICATION.md)
- [User journeys](docs/USER_JOURNEYS.md)
- [Master technology stack](docs/MASTER_TECH_STACK.md)
- [System architecture](docs/SYSTEM_ARCHITECTURE.md)
- [API contracts](docs/API_CONTRACTS.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [Voice architecture](docs/VOICE_ARCHITECTURE.md)
- [AI and Sarvam integration](docs/AI_AND_SARVAM_INTEGRATION.md)
- [Security and privacy](docs/SECURITY_AND_PRIVACY.md)
- [Development roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Branch workflow](docs/BRANCH_WORKFLOW.md)

See [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md) and [SECURITY.md](SECURITY.md) for repository-wide rules.
