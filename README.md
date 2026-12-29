<div align="center">

<img src="apps/web/public/images/landing/hero-family.jpg" alt="Setu — Closer, across every generation" width="100%" />

# S E T U

### *Every generation. Every connection. Every memory.*

An AI-powered family companion that brings grandparents, parents, young adults, and children closer through one calm, multilingual voice-and-text experience — uniting family communication, shared memories, StoryWorld, Smart Document Companion, Scam Shield, and everyday care.

**Built for the Sarvam AI Year-End Hackathon 2026 · Track 06: Call Family More**

<p>
  <a href="https://setu-flame.vercel.app">
    <img src="https://img.shields.io/badge/Live_App-setu--flame.vercel.app-D6A45F?style=for-the-badge&labelColor=081522" alt="Live App" />
  </a>
  <a href="https://setu-api-production-2cac4a1a.up.railway.app/health/ready">
    <img src="https://img.shields.io/badge/API_Status-Ready-F4D69A?style=for-the-badge&labelColor=10243A" alt="API Ready" />
  </a>
  <a href="docs/JUDGE_GUIDE.md">
    <img src="https://img.shields.io/badge/Judge_Guide-5--10_min_walkthrough-C87958?style=for-the-badge&labelColor=081522" alt="Judge Guide" />
  </a>
  <a href="https://setu-flame.vercel.app/demo">
    <img src="https://img.shields.io/badge/Instant_Demo-No_Login_Required-1C344B?style=for-the-badge&labelColor=081522" alt="Instant Demo" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-16.5.3-081522?style=flat-square&logo=next.js&logoColor=F4D69A" alt="Next.js 16.5.3" />
  <img src="https://img.shields.io/badge/React-19.3.1-081522?style=flat-square&logo=react&logoColor=F4D69A" alt="React 19.3.1" />
  <img src="https://img.shields.io/badge/TypeScript-5.9.3-081522?style=flat-square&logo=typescript&logoColor=D6A45F" alt="TypeScript 5.9.3" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.3.5-081522?style=flat-square&logo=tailwindcss&logoColor=F4D69A" alt="Tailwind CSS 4.3.5" />
  <img src="https://img.shields.io/badge/FastAPI-0.168.5-081522?style=flat-square&logo=fastapi&logoColor=F4D69A" alt="FastAPI 0.168.5" />
  <img src="https://img.shields.io/badge/Python-3.13-081522?style=flat-square&logo=python&logoColor=D6A45F" alt="Python 3.13" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL_17_+_RLS-081522?style=flat-square&logo=supabase&logoColor=F4D69A" alt="Supabase" />
  <img src="https://img.shields.io/badge/Redis-8.2-081522?style=flat-square&logo=redis&logoColor=C87958" alt="Redis 8.2" />
  <img src="https://img.shields.io/badge/Sarvam_AI-Saaras_|_Bulbul_|_Mayura_|_105B_|_Vision-081522?style=flat-square&labelColor=10243A&color=D6A45F" alt="Sarvam AI" />
</p>

**[Live App](https://setu-flame.vercel.app)** · **[Instant Demo](https://setu-flame.vercel.app/demo)** · **[Judge Guide](docs/JUDGE_GUIDE.md)** · **[Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)** · **[API Reference](apps/api/README.md)** · **[Security & RLS](docs/security/AUTHORIZATION_AND_RLS.md)** · **[Local Setup](docs/development/LOCAL_SETUP.md)**

</div>

---

## Navigation

| Section | Quick Jump |
| --- | --- |
| Product & Vision | [What is Setu?](#what-is-setu) · [Why Setu?](#why-setu) · [Product Capabilities](#product-capabilities) |
| Experience & Flows | [User Portals & Routes](#user-portals-and-application-navigation) · [End-to-End Journeys](#complete-user-journeys) |
| Engineering | [System Architecture](#system-architecture) · [Technology Stack](#technology-stack) · [Security & Privacy](#security-and-privacy-posture) |
| Production & Eval | [Production Deployment](#production-deployment) · [Current Status & Limitations](#implementation-status-and-honest-limitations) · [Judge Access](#for-hackathon-judges) |
| Developers | [Local Quick Start](#quick-start-for-developers) · [Documentation Hub](#documentation-index) · [Team & Governance](#team-and-branch-ownership) |

---

## What is Setu?

**Setu** (meaning *bridge*) is a deployed, full-stack AI family companion designed so technology brings generations closer instead of adding friction.

Instead of scattering family life across disconnected messaging apps, reminder tools, document viewers, and scam checkers, Setu offers **one unified companion** accessible from four calm destinations — **Home**, **Family**, **Memories**, and **You** — paired with a persistent, multilingual **Talk to Setu** assistant supporting **10 Indian and English locales** (`en-IN`, `hi-IN`, `te-IN`, `ta-IN`, `kn-IN`, `ml-IN`, `bn-IN`, `mr-IN`, `gu-IN`, `pa-IN`).

> **Design Identity:** Setu uses its **Midnight Embrace** palette — deep midnight navy (`#081522`), cosmic navy (`#10243A`), ocean blue (`#1C344B`), champagne gold (`#D6A45F`), warm luminous gold (`#F4D69A`), copper amber (`#C87958`), and warm ivory (`#F3E7D4`) — crafted for high contrast, elder readability, and emotional warmth.

| Surface | Live URL | Environment |
| --- | --- | --- |
| Public Web App & Portal | [https://setu-flame.vercel.app](https://setu-flame.vercel.app) | Vercel Hobby (`Node 22.x`, `main` `0afc35d`) |
| Isolated Sample Demo (no sign-in) | [https://setu-flame.vercel.app/demo](https://setu-flame.vercel.app/demo) | Browser-isolated sample state |
| FastAPI Backend API | [https://setu-api-production-2cac4a1a.up.railway.app](https://setu-api-production-2cac4a1a.up.railway.app) | Railway (`setu-api`, `0.0.0.0:8080`) |
| Liveness / Readiness Probes | [`/health/live`](https://setu-api-production-2cac4a1a.up.railway.app/health/live) · [`/health/ready`](https://setu-api-production-2cac4a1a.up.railway.app/health/ready) | HTTP `200 ok` / `200 ready` |
| Backend Capabilities (via BFF) | [`/api/v1/system/capabilities`](https://setu-flame.vercel.app/api/v1/system/capabilities) | Proxied Next.js BFF → FastAPI |

---

## Why Setu?

Families separated by cities, countries, languages, and digital comfort face recurring gaps:

| Family Member | Everyday Problem | How Setu Helps |
| --- | --- | --- |
| **Grandparents & Elders** | Complex menus, English-only apps, suspicious KYC/OTP calls, dense medical/insurance PDFs, fading oral histories | Large readable controls, Telugu/Hindi/regional script voice & text replies, OTP-redacted Scam Shield warnings, plain-language document explanations, faithful StoryWorld preservation |
| **Parents & Caregivers** | Tracking doctor appointments, household promises, bill due dates, and elder safety across busy weeks | Shared commitments, in-app reminders, Activity bell updates, trusted-contact safety sharing, and role-scoped family visibility |
| **Young Adults** | Wanting meaningful calls home instead of rushed check-ins; language nuance with elders | **Pre-Call Briefing** summarizing pending promises, events, and updates before calling home; translated family context |
| **Children** | Missing family heritage and grandparents' stories | Faithful **StoryWorld** illustrated chapters with warm female narration and **Family Fun** quizzes/activities |

---

## Product Capabilities

Every status below reflects the **actual verified state of commit `0afc35d` deployed in production**:

| # | Capability | How It Works | AI / Models | Status |
| :-: | --- | --- | --- | :---: |
| **A** | **Setu Voice Companion** | Persistent `Talk to Setu` assistant in 10 locales; `SetuSupervisor` routes across 6 internal specialists with confirmation-gated proposals | `sarvam-105b-conversations`, `bulbul:v4-flash` (female voices), `saaras:v4` | Chat & TTS **Prod-Verified**; mic STT *Not Prod-Verified* |
| **B** | **Family Connect** | Family circle constellation, RBAC (`admin` to `child`), recipient-scoped invites (`000010`), messages | `mayura:v1` translate wired | **Prod-Verified** (RBAC & invites) |
| **C** | **Memory & Commitments** | Track, reschedule, and cancel promises (`commitments`, `commitment_events`) with RLS | Supervisor proposes actions | **Local E2E & API Live** |
| **D** | **Pre-Call Briefing** | Summarizes pending promises, events, reminders, and stories before calling home; optional spoken readout | `bulbul:v4-flash` + browser fallback | **Prod-Loaded & Local E2E** |
| **E** | **Scam Shield** | Redacts OTP/PIN/CVV/4+ digits before storage or LLM; URL heuristics + non-verdict disclaimer + `SHA-256` hash | `sarvam-105b` + heuristics | **Prod-Verified** (`HIGH RISK`, `[REDACTED]`) |
| **F** | **Document Companion** | Private `setu-documents` upload, `pypdf` / Sarvam Vision OCR, Redis extraction job, signed download, localized `/ask` | `sarvam-105b`, `sarvam-vision`, `pypdf` | Text bill **Prod-Verified**; Vision *Not Prod-Verified* |
| **G** | **Memory Vault** | Preserves original text untouched alongside optional translation, tags, and `setu-memories` voice clips | Original preserved | **Local E2E** (Prod GET `200`) |
| **H** | **StoryWorld** | 7-step job tracker, 3-4 faithful scenes, `setu-worker` Bulbul narration, private `setu-storyworld` WAV playback | `saaras:v4`, `mayura:v1`, `sarvam-105b`, `bulbul:v4-flash` | **Prod-Verified** *(motion-illustrated, not video)* |
| **I** | **Care & Reminders** | Shared events, commitments, in-app reminders, and Activity bell updates | Deterministic scheduling | CRUD **Prod-Verified**; bell local E2E |
| **J** | **Family Fun** | Age-friendly quizzes, cultural prompts, and shared activities (`GET /api/v1/fun/activities`) | Curated library | **Local E2E & API Live** |
| **K** | **Accessibility & Privacy** | 10 Indian/English locales, large text, simplified mode, reduced motion, consents, export/deletion requests | Female Bulbul IDs per locale | **UI & API Live**; email unset |

<div align="center">
  <img src="apps/web/public/images/landing/storyworld-grandmother.jpg" alt="StoryWorld — Turning elders' stories into illustrated memories" width="49%" />
  <img src="apps/web/public/images/landing/memory-tree.jpg" alt="Family Memory Vault" width="49%" />
</div>

---

## User Portals and Application Navigation

The authenticated portal preserves Setu's calm four-destination navigation (**Home**, **Family**, **Memories**, **You**) plus contextual deep-linked workspaces and the global **Talk to Setu** overlay. Every route below exists in `apps/web/src/app/`.

| Route | Portal / Surface | Primary Components | Key Backend APIs | Status |
| --- | --- | --- | --- | :---: |
| `/` | Cinematic Brand Intro | `IntroExperience`, `IntroCanvas` (Three.js/canvas) | Public static assets & Web Audio score | **Prod-Verified** |
| `/landing` | Public Product Landing | `LandingContent`, `HeroSection`, `StoryWorldSection`, `TrustSection` | Public static assets | **Prod-Verified** |
| `/login`, `/signup` | Authentication | `LoginForm`, `SignupForm`, `GoogleSignInButton` | `/api/auth/login`, `/api/auth/signup`, `/api/auth/google` | **Prod-Live** (OAuth verified) |
| `/forgot-password`, `/reset-password` | Password Recovery | `ForgotPasswordForm`, `ResetPasswordForm` | `/api/auth/forgot-password`, `/api/auth/reset-password` | **UI Live** (email needs Resend) |
| `/auth/callback` | PKCE & `token_hash` Handler | Route handler (`route.ts`) | Supabase `/auth/v1/token?grant_type=pkce`, `/verify` | **Prod-Configured** |
| `/enter` | Post-Auth Redirect Gate | Server session resolver | `getServerSession()` → `/app` | **Prod-Live** |
| `/app` | **Home** Workspace | `HomeWorkspace`, `PortalShell`, `VoiceSessionOverlay` | `/api/v1/families`, `/briefing`, `/notifications`, `/assistant/*` | **Prod-Verified** |
| `/app/family` | **Family** Circle | `FamilyWorkspace`, `FamilyConstellation`, `InviteAcceptView` | `/api/v1/families/*`, `/me/invitations`, `/relationships` | **Prod-Verified** |
| `/app/invite/[token]` | Invitation Acceptance | `InviteAcceptView` | `POST /api/v1/invitations/accept` | **Implemented** |
| `/app/memories` | **Memories** Vault | `MemoriesWorkspace` | `/api/v1/families/{id}/memories/*` + `setu-memories` | **Local E2E Verified** |
| `/app/storyworld` | **StoryWorld** Studio | `StoryWorldWorkspace` | `/stories/*`, `/process`, `/jobs/*/retry`, `/narration-audio` | **Prod-Verified** |
| `/app/documents` | **Document Companion** | `DocumentsWorkspace` | `/api/v1/documents/*`, `/extract-file`, `/ocr-job`, `/ask`, `/download-url` | **Prod-Verified** |
| `/app/safety` | **Scam Shield** | `SafetyWorkspace` | `/api/v1/safety/analyze`, `/history`, `/analyses/{id}/share` | **Prod-Verified** |
| `/app/care` | **Care & Reminders** | `CareWorkspace` | `/commitments/*`, `/reminders/*`, `/events/*` | **Prod-Verified** (CRUD) |
| `/app/briefing` | **Pre-Call Briefing** | `BriefingWorkspace` | `GET /api/v1/families/{id}/briefing`, `/assistant/tts/stream` | **Prod-Loaded** |
| `/app/fun` | **Family Fun** | `FunWorkspace` | `GET /api/v1/fun/activities` | **API Live** |
| `/app/you` | **You** (Account, Privacy, Consent) | `YouWorkspace` | `/me/profile`, `/me/privacy`, `/me/consents/*`, `/export-requests`, `/deletion-requests`, `/trusted-contacts` | **API Live** |
| `/demo`, `/demo/*` | Isolated Sandbox Portal (11 routes) | Full portal in `demoMode` (`demo-data.ts`) | **Zero production API or database access** | **Prod-Live (`200`)** |

See [docs/product/PORTALS_AND_FEATURES.md](docs/product/PORTALS_AND_FEATURES.md) for screen-by-screen details.

---

## Complete User Journeys

### 1. Google OAuth PKCE Sign-In & Session Flow

```mermaid
sequenceDiagram
    actor User
    participant Web as Next.js App & BFF
    participant SB as Supabase Auth (setu-dev)
    participant API as FastAPI (Railway)

    User->>Web: Click "Continue with Google" (/api/auth/google)
    Web->>Web: Generate PKCE verifier/challenge + OAuth state
    Web-->>User: 307 Redirect + HttpOnly Secure SameSite=Lax cookies
    User->>SB: Authenticate via Google OAuth consent
    SB-->>User: 302 Redirect to /auth/callback?code=...&state=...
    User->>Web: GET /auth/callback
    Web->>SB: POST /auth/v1/token?grant_type=pkce
    SB-->>Web: ES256 access_token + refresh_token
    Web-->>User: Set HttpOnly session cookies, redirect to /enter -> /app
    User->>Web: Portal loads GET /api/v1/families
    Web->>API: Forward Bearer JWT via Next.js BFF proxy
    API->>SB: Verify ES256 signature via cached JWKS
    API-->>Web: 200 Family records (RLS-scoped to caller)
```

### 2. Multilingual Voice Turn (`Talk to Setu` — Telugu / Hindi / English / 7 more)

```mermaid
sequenceDiagram
    actor User
    participant UI as VoiceSessionOverlay
    participant BFF as Next.js BFF (/api/v1/*)
    participant Sup as FastAPI SetuSupervisor
    participant Sarvam as Sarvam AI API

    User->>UI: Speak or type in Telugu ("నమస్కారం సేతు...")
    opt Microphone audio captured
        UI->>BFF: POST /api/v1/assistant/stt (multipart)
        BFF->>Sup: Bearer JWT + audio
        Sup->>Sarvam: POST /speech-to-text (saaras:v4)
        Sarvam-->>Sup: Native-script transcript + language
    end
    UI->>BFF: POST /api/v1/assistant/chat/stream (SSE)
    BFF->>Sup: Bearer JWT + bounded history
    Sup->>Sup: Script detect + route to 1 of 6 specialists
    Sup->>Sarvam: POST /v2/chat/completions (sarvam-105b-conversations)
    Sarvam-->>Sup: Streaming native-script reply
    Sup-->>UI: SSE word deltas (318 ms first word measured)
    UI->>BFF: POST /api/v1/assistant/tts/stream
    BFF->>Sup: Reply + resolved female locale speaker
    Sup->>Sarvam: POST /text-to-speech (bulbul:v4-flash)
    Sarvam-->>UI: Streamed WAV audio chunks -> playback
```

### 3. StoryWorld Async Processing & Narration Pipeline

```mermaid
flowchart LR
    U[StoryWorld UI] -->|1. POST stories| API[FastAPI API]
    API -->|2. Save story and jobs| DB[(Supabase PostgreSQL)]
    U -->|3. POST process| API
    API -->|4. Translate and draft scenes| S105[Sarvam 105B]
    API -->|5. RPUSH story_processing| R[(Redis 8.2 Private)]
    R -->|BLPOP| W[setu-worker]
    W -->|6. Mark completed| R
    U -->|7. Generate Narration| API
    API -->|8. RPUSH narration_generation| R
    W -->|9. Synthesize WAV| TTS[Bulbul v4 Flash]
    W -->|10. Store 300s ephemeral key| R
    API -->|11. Upload via caller JWT| ST[(setu-storyworld Bucket)]
    U -->|12. Play narration-audio| API
    API -->|Signed URL| U
```

More journeys (Document Companion, Scam Shield, Family Invitations, Care & Reminders) live in [docs/product/USER_FLOWS.md](docs/product/USER_FLOWS.md).

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client[Browser Client]
        UI[Next.js 16 and React 19 UI]
    end

    subgraph Vercel[Vercel Hobby - Node 22.x]
        APP[App Router - 29 Pages]
        AUTH[Auth Route Handlers and PKCE Cookies]
        BFF[BFF Proxy - api/v1]
    end

    subgraph Railway[Railway - Isolated Setu Project]
        API[setu-api - FastAPI 111 Endpoints]
        REDIS[(setu-redis - Redis 8.2 Private)]
        WORKER[setu-worker - Async Queue Consumer]
    end

    subgraph Supabase[Supabase Cloud - setu-dev]
        SBA[Supabase Auth - ES256 JWKS]
        PG[(PostgreSQL 17 - 36 Tables and RLS)]
        ST[(4 Private Storage Buckets)]
    end

    subgraph AI[Sarvam AI - Server-Side Key Only]
        SV[Saaras, Bulbul, Mayura, 105B, Vision]
    end

    UI --> APP
    UI --> AUTH
    UI --> BFF
    AUTH --> SBA
    BFF -->|Bearer JWT| API
    API -->|JWKS Verify| SBA
    API -->|Caller JWT and RLS| PG
    API -->|Caller JWT and RLS| ST
    API -->|RPUSH and Lock| REDIS
    REDIS -->|BLPOP| WORKER
    WORKER -->|Bulbul TTS| SV
    API -->|Server-Side Key| SV
```

Read the full deep dive in [docs/architecture/SYSTEM_ARCHITECTURE.md](docs/architecture/SYSTEM_ARCHITECTURE.md).

---

## Technology Stack

Every version below is verified directly against `pnpm-lock.yaml` and the active Python 3.13 environment (`apps/api/pyproject.toml`):

### Frontend (`apps/web` + `packages/*`)
| Technology | Locked Version | Role in Setu |
| --- | --- | --- |
| Next.js (App Router + Turbopack) | `16.5.3` | Web application, SSR, BFF proxy (`/api/v1/[...path]`), auth route handlers |
| React / React DOM | `19.3.1` | Component rendering and streaming UI |
| TypeScript | `5.9.3` | Strict typing across app and workspace packages |
| Tailwind CSS | `4.3.5` | Styling with `@setu/design-tokens` Midnight Embrace tokens |
| Zustand | `5.1.1` | Portal state and server-reconciled optimistic updates |
| TanStack React Query | `5.108.9` | Installed for query infrastructure |
| Zod | `4.6.7` | Runtime validation for auth forms and API routes |
| Three.js | `0.188.0` | Cinematic intro canvas visuals |
| GSAP / Motion | `3.15.1` / `12.43.0` | Choreographed transitions with reduced-motion support |
| Lucide React | `0.562.0` | Accessible vector iconography |
| pnpm Workspaces | `10.26.0` | Monorepo (`apps/web`, `packages/*`) |

### Backend, Queue & AI (`apps/api` + `agents/`)
| Technology | Version | Role in Setu |
| --- | --- | --- |
| Python | `3.13` | API and worker runtime |
| FastAPI / Uvicorn | `0.168.5` / `0.58.0` | Async HTTP API, SSE streaming, OpenAPI schema |
| Pydantic / pydantic-settings | `2.14.4` / `2.16.4` | Typed request/response contracts & env config |
| HTTPX | `0.29.0` | Persistent keep-alive async client for Sarvam & Supabase REST/Storage |
| PyJWT `[crypto]` | `2.15.1` | Asymmetric `ES256`/`RS256` JWKS verification w/ 10s leeway |
| `python-multipart` / `pypdf` | `0.0.37` / `6.21.4` | File uploads & local PDF text extraction |
| `redis` (asyncio) | `6.4.0` | Queue dispatch, distributed `SET NX EX` locks, ephemeral audio cache |
| SQLAlchemy / `asyncpg` | `2.1.10` / `0.32.0` | Optional direct-PG pool & 36-table ORM models (PostgREST primary in prod) |
| Sarvam AI APIs | Live v1/v2/doc-ai | `saaras:v4`, `bulbul:v4-flash`, `mayura:v1`, `sarvam-translate:v1`, `sarvam-105b`, `sarvam-105b-conversations`, `sarvam-vision` |

### Infrastructure, Database & Quality
| Layer | Tooling & Versions |
| --- | --- |
| Database / Auth / Storage | Supabase Cloud (`PostgreSQL 17`, `PostgREST`, `Supabase Auth ES256`, `4` private buckets, `71` active RLS policies) |
| Hosting | Vercel Hobby (`Node 22.x`), Railway (`setu-api`, `setu-worker`, `setu-redis` `redis:8.2.13` via `Dockerfile`) |
| CI / Quality | GitHub Actions (`Setu CI`), Vitest `4.1.12`, Testing Library `16.3.3`, ESLint `9.39.5`, Pytest `9.2.0`, `pytest-asyncio` `1.5.0`, Ruff `0.17.8`, Mypy `1.20.2` |

> **Note:** Earlier planning docs mentioned `shadcn/ui`, `Radix UI`, `React Hook Form`, `Recharts`, `next-intl`, `ARQ`, `LangGraph`, `Playwright`, and `FFmpeg`. Those packages are **not installed** in the current release — see [docs/MASTER_TECH_STACK.md](docs/MASTER_TECH_STACK.md) vs. actual manifests.

---

## Security and Privacy Posture

- **Family-private by default:** All `36` public PostgreSQL tables enforce Row Level Security (`71` active policies across `supabase/migrations/`), with recursion-safe `SECURITY DEFINER` helpers pinned to `search_path = public, auth`.
- **Zero privileged keys in production frontend or backend user paths:** `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` are **intentionally unset** in production; all database and Storage operations forward the verified **caller JWT** so PostgreSQL/Storage RLS stays authoritative.
- **Hardened Auth:** PKCE S256 + `OAuth state` verification, `HttpOnly; Secure; SameSite=Lax` cookies, ES256 JWKS verification on FastAPI (`JWT_LEEWAY_SECONDS = 10`), and refresh-token coalescing in the BFF.
- **Untrusted-data hygiene:** User uploads, URLs, transcripts, and retrieved context are wrapped in `<untrusted_context>` envelopes as data, never instructions.
- **Scam Shield redaction:** OTPs, PINs, CVVs, card numbers, and `4+` digit runs are redacted (`[REDACTED]`) before persistence or LLM submission; raw messages are hashed (`SHA-256`).
- **No secrets in browser or Redis:** `SARVAM_API_KEY` exists only on Railway `setu-api` and `setu-worker`. Worker jobs never receive user JWTs — generated Bulbul WAV bytes transit via a `300s`-TTL Redis key consumed by the API under the caller's JWT.
- **No unsafe claims:** Setu never claims medical diagnosis, definitive fraud verdicts, or emergency dispatch. `voice_cloning`, `voice_calling`, and `whatsapp_notifications` are locked off.

Full details: [docs/security/AUTHENTICATION.md](docs/security/AUTHENTICATION.md) · [docs/security/AUTHORIZATION_AND_RLS.md](docs/security/AUTHORIZATION_AND_RLS.md) · [docs/security/PRIVACY_AND_STORAGE.md](docs/security/PRIVACY_AND_STORAGE.md).

---

## Production Deployment

Setu runs live across three isolated services (see [docs/deployment/PRODUCTION_DEPLOYMENT.md](docs/deployment/PRODUCTION_DEPLOYMENT.md)):

| Service | Platform | Live Config Summary | Monthly Plan |
| --- | --- | --- | --- |
| `setu` (Web + BFF) | Vercel (`chvramarajus-projects`) | Root `apps/web`, `main` `0afc35d`, `Node 22.x`, `vercel.json` | Hobby (`$0/mo`) |
| `setu-api` | Railway (`Pujitha Chekuri's Projects` / `setu`) | `apps/api/Dockerfile`, `uvicorn` on `${PORT}`, `/health/live`, `~148 MB` RAM | Limited Trial (`$5` / 30d; no card) |
| `setu-redis` | Railway (`setu`) | `redis:8.2.13`, `redis-volume`, private `redis.railway.internal` only (`~6 MB` container RAM) | Included in `setu` Trial |
| `setu-worker` | Railway (`setu`) | `apps/api/Dockerfile`, `python -m app.worker`, unexposed (`~70 MB` RAM) | Included in `setu` Trial |
| `setu-dev` (DB / Auth / Storage) | Supabase Cloud (`ap-south-1`) | PostgreSQL 17, ES256 Auth, `Site URL: https://setu-flame.vercel.app`, 4 private buckets | Free (`$0/mo`) |

---

## Implementation Status and Honest Limitations

- **Production-Verified (`0afc35d`):** Landing/intro, BFF proxy, ES256/JWKS Auth, CORS allow/deny, Family Circle (incl. recipient-scoped invitations), Telugu `sarvam-105b-conversations` chat streaming (`318 ms` first word) & `bulbul:v4-flash` TTS streaming (`4203 ms` first audio), Document text extraction + Redis worker + signed `setu-documents` download + Q&A, StoryWorld pipeline + `setu-worker` Bulbul narration + private `setu-storyworld` WAV playback, Scam Shield (`[REDACTED]` + `sarvam-105b`), Reminders create/reload/delete.
- **Implemented, Not Production-Verified:** Live microphone `Saaras` STT, scanned-image/PDF `Sarvam Vision` OCR in production, persistent `setu-memories` audio upload in production (verified locally), Reminder `Send now` bell delivery in production (verified locally), email signup/login/password-reset email delivery (`RESEND_API_KEY` unset).
- **Fallback / Scoped Capabilities:** StoryWorld uses **motion-illustrated fallback scenes** (approved Setu artwork + synchronized captions + Bulbul narration), **not generated video**. `whatsapp_notifications`, `voice_calling`, and `voice_cloning` are intentionally locked.
- **Unapplied Security Migrations (pending approval):** `20261227000008` and `20261227000009` are committed and tested but **not yet applied** to live `setu-dev`. Migrations `000001`–`000007` and `000010` are live.
- **Known Minor Production Polish Backlog:** `/favicon.ico` returns `404` on `/app` (`icon.svg` is `200`); one-time React `#418` hydration warning on `/login` → `/app` redirect; empty-body document Q&A echoed the tag `<untrusted_context>`; stale UI placeholder on `/app/family` (`"live Mayura auto-translate awaits API key"`).

---

## For Hackathon Judges

- **Try instantly (no login required):** [https://setu-flame.vercel.app/demo](https://setu-flame.vercel.app/demo) — completely isolated sandbox with sample family data.
- **Full 5–10 minute evaluation walkthrough:** [docs/JUDGE_GUIDE.md](docs/JUDGE_GUIDE.md) — covers every portal, sample Telugu/English prompts, synthetic Scam Shield & bill tests, StoryWorld playback, expected outputs, and troubleshooting.
- **Dedicated production judge account:** Checked read-only on `setu-dev` — **no dedicated judge account exists yet**; see [docs/JUDGE_GUIDE.md#dedicated-judge-account-status](docs/JUDGE_GUIDE.md#dedicated-judge-account-status) for safe creation steps (never uses personal accounts or exposes existing family data).

---

## Quick Start for Developers

```powershell
# 1. Frontend (Node 22+, pnpm 10.26+)
pnpm install --frozen-lockfile
pnpm dev:web

# 2. Backend API (Python 3.13, uv)
cd apps/api
uv sync
uv run uvicorn app.main:app --reload --port 8000

# 3. Optional Redis worker (requires Docker / Redis on 127.0.0.1:6379)
uv run python -m app.worker

# 4. Run quality checks
pnpm check                  # typecheck + eslint + vitest (61 tests)
cd apps/api && uv run pytest && uv run ruff check app tests && uv run mypy app tests
```

Full setup instructions & env templates: [docs/development/LOCAL_SETUP.md](docs/development/LOCAL_SETUP.md) · [docs/development/ENVIRONMENT_CONFIGURATION.md](docs/development/ENVIRONMENT_CONFIGURATION.md) · [docs/development/TESTING.md](docs/development/TESTING.md).

---

## Documentation Index

| Domain | Documents |
| --- | --- |
| **Judge Guide** | [docs/JUDGE_GUIDE.md](docs/JUDGE_GUIDE.md) |
| **Architecture** | [System](docs/architecture/SYSTEM_ARCHITECTURE.md) · [Frontend](docs/architecture/FRONTEND_ARCHITECTURE.md) · [Backend](docs/architecture/BACKEND_ARCHITECTURE.md) · [Database](docs/architecture/DATABASE_ARCHITECTURE.md) · [AI](docs/architecture/AI_ARCHITECTURE.md) · [Background Jobs](docs/architecture/BACKGROUND_PROCESSING.md) |
| **Product** | [Overview](docs/product/PRODUCT_OVERVIEW.md) · [User Guide](docs/product/USER_GUIDE.md) · [User Flows](docs/product/USER_FLOWS.md) · [Portals & Features](docs/product/PORTALS_AND_FEATURES.md) |
| **Security** | [Authentication](docs/security/AUTHENTICATION.md) · [Authorization & RLS](docs/security/AUTHORIZATION_AND_RLS.md) · [Privacy & Storage](docs/security/PRIVACY_AND_STORAGE.md) · [SECURITY.md](SECURITY.md) |
| **Integrations** | [Sarvam AI](docs/integrations/SARVAM_AI.md) · [Supabase](docs/integrations/SUPABASE.md) · [Redis & Workers](docs/integrations/REDIS_AND_WORKERS.md) |
| **Deployment** | [Architecture](docs/deployment/DEPLOYMENT_ARCHITECTURE.md) · [Production Runbook](docs/deployment/PRODUCTION_DEPLOYMENT.md) |
| **Development** | [Local Setup](docs/development/LOCAL_SETUP.md) · [Environment Vars](docs/development/ENVIRONMENT_CONFIGURATION.md) · [Testing](docs/development/TESTING.md) · [Contributing](docs/development/CONTRIBUTING.md) |
| **Sub-Packages** | [apps/web](apps/web/README.md) · [apps/api](apps/api/README.md) · [agents](agents/README.md) · [supabase](supabase/README.md) · [database](database/README.md) · [packages](packages/README.md) |
| **Existing Specs** | [Full Docs Index](docs/README.md) · [AGENTS.md](AGENTS.md) · [CONTRIBUTING.md](CONTRIBUTING.md) |

---

## Team and Branch Ownership

| Area | Owner | Branch | Scope |
| --- | --- | --- | --- |
| Backend, API & Integration | Pandu / Ramaraju | `ramaraju/backend` | `apps/api`, Railway deployment, BFF contract |
| Frontend & Auth UX | Sanjith | `sanjit/frontend`, `sanjit/auth-integration` | `apps/web`, `packages/design-tokens`, Vercel |
| Database & RLS | Nikhil | `nikhil/database` | `supabase/migrations`, `supabase/tests`, `database/` |
| AI/ML & Sarvam | Sanjay | `sanjay/ai-ml` | `agents/`, Sarvam adapters & evaluation |

`develop` is the integration branch and `main` is the protected release branch (PR-only, CI required, force-pushes and deletions disabled). See [docs/BRANCH_WORKFLOW.md](docs/BRANCH_WORKFLOW.md) and [docs/PROJECT_GOVERNANCE.md](docs/PROJECT_GOVERNANCE.md).

---

<div align="center">
  <img src="apps/web/public/images/landing/sunset-family-cta-v2.jpg" alt="Closer, across every generation" width="100%" />
  <p><sub><strong>Setu</strong> — Sarvam AI Year-End Hackathon 2026 · Track 06: Call Family More</sub></p>
</div>
