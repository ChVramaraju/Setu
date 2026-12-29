# Complete User Flows & System Workflows

All diagrams below reflect the **actual code paths** implemented across `apps/web`, `apps/api`, `supabase/migrations/`, and `apps/api/app/worker.py`.

## 1. New User Signup, Email Login & Session Restoration

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#10243A', 'primaryTextColor': '#F3E7D4', 'primaryBorderColor': '#D6A45F', 'lineColor': '#D6A45F', 'actorBkg': '#10243A', 'actorBorder': '#D6A45F', 'actorTextColor': '#F3E7D4', 'signalColor': '#F4D69A', 'signalTextColor': '#F3E7D4'}}}%%
sequenceDiagram
    actor User
    participant Web as Next.js (/login, /signup)
    participant Auth as /api/auth/* & /auth/callback
    participant SB as Supabase Auth (GoTrue)
    participant BFF as /api/v1/[...path]

    User->>Web: Submit signup/login form (Zod validated)
    Web->>Auth: POST /api/auth/signup or /api/auth/login
    Auth->>SB: GoTrue REST call (anon key only)
    SB-->>Auth: Session tokens or confirmation email prompt
    Auth-->>Web: Set HttpOnly Secure SameSite=Lax cookies
    Note over User,Auth: On email links, /auth/callback verifies token_hash + type
    User->>Web: Navigate or hard-reload /app
    Web->>BFF: Parallel initial API fetches (after session confirmed)
    BFF->>BFF: Check JWT exp (5s buffer), coalesce refresh if expired
    BFF-->>Web: 200 hydrated portal state
```

## 2. Google OAuth PKCE Login

See the sequence diagram in the [Root README](../../README.md#1-google-oauth-pkce-sign-in--session-flow).

## 3. Joining a Family via Recipient-Scoped Invitation (Migration `000010`)

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#10243A', 'primaryTextColor': '#F3E7D4', 'primaryBorderColor': '#D6A45F', 'lineColor': '#D6A45F', 'secondaryColor': '#1C344B', 'tertiaryColor': '#081522'}}}%%
flowchart LR
    A["Family Admin<br/>(/app/family)"] -->|"POST /families/{id}/invitations"| API["FastAPI"]
    API -->|"Insert hashed token +<br/>recipient email"| DB[("family_invitations<br/>(RLS enforced)")]
    B["Invited Recipient<br/>signs in with matching email"] -->|"GET /me/invitations"| API
    API -->|"RPC scoped to<br/>auth.jwt() email"| DB
    DB -->|"Pending invites only"| B
    B -->|"POST /me/invitations/{id}/accept"| API
    API -->|"Atomic accept RPC:<br/>creates membership"| DB
```

## 4. Document Upload, Extraction, Signed Download & Q&A

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#10243A', 'primaryTextColor': '#F3E7D4', 'primaryBorderColor': '#D6A45F', 'lineColor': '#D6A45F', 'actorBkg': '#10243A', 'actorBorder': '#D6A45F', 'actorTextColor': '#F3E7D4', 'signalColor': '#F4D69A', 'signalTextColor': '#F3E7D4'}}}%%
sequenceDiagram
    actor User
    participant UI as DocumentsWorkspace
    participant API as FastAPI /documents
    participant ST as Supabase Storage (setu-documents)
    participant Redis as Redis + setu-worker
    participant SV as Sarvam 105B / Vision
    participant DB as PostgreSQL (RLS)

    User->>UI: Upload PDF/image or type bill text
    UI->>API: POST /api/v1/documents/extract-file (multipart)
    API->>ST: Upload bytes under caller JWT
    API->>Redis: RPUSH document_extraction job
    Redis-->>API: Worker processes metadata (completed)
    API->>SV: Summarize (sarvam-105b) or OCR (/doc-ai/v1/job/parse)
    API->>DB: Insert documents, jobs, extractions
    API-->>UI: 201 (category, dates, amounts, summary, sourceLabel)
    User->>UI: Ask "What is the amount due?"
    UI->>API: POST /documents/{id}/ask
    API->>SV: Grounded Q&A over extracted text
    API-->>UI: 200 Localized answer + source
    User->>UI: Click Download
    UI->>API: GET /documents/{id}/download-url
    API->>ST: Mint short-lived signed URL (caller JWT)
    API-->>UI: Signed download URL
```

## 5. Scam Shield Analysis & Trusted-Contact Sharing

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#10243A', 'primaryTextColor': '#F3E7D4', 'primaryBorderColor': '#D6A45F', 'lineColor': '#D6A45F', 'secondaryColor': '#1C344B', 'tertiaryColor': '#081522'}}}%%
flowchart LR
    U["User pastes suspicious<br/>SMS / link"] -->|"POST /safety/analyze"| R["redact_sensitive_payload()<br/>Masks OTP/PIN/CVV/4+ digits"]
    R --> H["URL & keyword heuristics<br/>(HTTP, shorteners, IP, TLD)"]
    R --> S["Sarvam 105B<br/>cautious assessment"]
    H & S --> DB[("safety_analyses<br/>SHA-256 hash + redacted excerpt")]
    DB --> UI["Risk category + indicators +<br/>non-verdict safe next steps"]
    UI -.->|"Optional user-confirmed"| SH["POST /analyses/{id}/share<br/>trusted_contact_shares"]
```

## 6. Creating & Delivering an In-App Reminder

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#10243A', 'primaryTextColor': '#F3E7D4', 'primaryBorderColor': '#D6A45F', 'lineColor': '#D6A45F', 'secondaryColor': '#1C344B', 'tertiaryColor': '#081522'}}}%%
flowchart LR
    U["Care Workspace<br/>(/app/care)"] -->|"POST /families/{id}/reminders"| API["FastAPI care.py"]
    API --> DB[("reminders table")]
    U -->|"Click Send now"| DEL["POST /reminders/{id}/deliver"]
    DEL --> N[("notifications table<br/>category='reminders'")]
    DEL -->|"201 notification payload"| BELL["Header Activity Bell<br/>(instant unread prepend)"]
```

For StoryWorld and Voice Assistant sequence diagrams, see the [Root README](../../README.md#complete-user-journeys).
