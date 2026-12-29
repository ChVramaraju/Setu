# Frontend Architecture

The web application lives in `apps/web` (`@setu/web`), part of the pnpm `10.26.0` workspace alongside `packages/design-tokens`, `packages/shared-types`, `packages/shared-schemas`, and `packages/api-client`.

## Framework & Libraries

Verified from `pnpm-lock.yaml`:

- **Next.js `16.5.3`** (App Router, Turbopack build, `poweredByHeader: false`, `reactStrictMode: true`)
- **React `19.3.1`** / **React DOM `19.3.1`**
- **TypeScript `5.9.3`**
- **Tailwind CSS `4.3.5`** with Midnight Embrace semantic tokens (`packages/design-tokens/src/index.css`)
- **Zustand `5.1.1`** (`src/stores/portal-store.ts`) — single client state store synchronized against backend API responses via `src/services/portal-sync.ts`
- **TanStack React Query `5.108.9`** — installed in workspace dependencies
- **Zod `4.6.7`** — auth form validation and route payload parsing
- **Three.js `0.188.0`**, **GSAP `3.15.1`**, **Motion `12.43.0`** — intro canvas, editorial reveals, portal transitions (honoring reduced motion)
- **Lucide React `0.562.0`** — icons

## Directory Layout

```text
apps/web/
├── public/
│   ├── audio/setu-intro-score.wav
│   └── images/ (auth/, demo/, features/, intro/, landing/, portal/)
├── src/
│   ├── app/                      # 29 page routes + 12 API/callback route handlers
│   │   ├── page.tsx              # / (Cinematic Intro)
│   │   ├── landing/              # /landing
│   │   ├── login/, signup/, forgot-password/, reset-password/, enter/
│   │   ├── auth/callback/route.ts
│   │   ├── api/auth/*            # 8 GoTrue REST cookie handlers
│   │   ├── api/assistant/*       # Legacy server-side routes (unused by main UI)
│   │   ├── api/v1/[...path]/route.ts  # Production BFF proxy -> FastAPI
│   │   ├── app/*                 # 11 authenticated portal routes
│   │   └── demo/*                # 11 isolated sandbox routes
│   ├── components/               # Feature UI modules (assistant, auth, briefing, care,
│   │                             #   documents, family, fun, home, intro, landing,
│   │                             #   memories, portal, safety, you)
│   ├── lib/                      # auth/, assistant/, intro/, landing/, portal/
│   ├── services/                 # api-client.ts, contracts.ts, feature-flags.ts,
│   │                             #   portal-sync.ts, sarvam-adapter.ts
│   └── stores/portal-store.ts    # Portal state + optimistic reconciliation
├── next.config.ts
└── vercel.json
```

## BFF Proxy Architecture (`/api/v1/[...path]/route.ts`)

Browser JavaScript **never** reads Supabase JWTs from `localStorage`. Every authenticated call uses a same-origin `/api/v1/...` path:

1. **Public path bypass:** Only `system/capabilities` skips authentication.
2. **Same-origin mutation guard:** `POST`, `PATCH`, `PUT`, and `DELETE` reject cross-origin `Origin` headers.
3. **Token hydration & refresh coalescing:**
   - Reads `setu_sb_access_token` and `setu_sb_refresh_token` from `HttpOnly` cookies.
   - Pre-refreshes expiring tokens (`5s` buffer) via Supabase `/auth/v1/token?grant_type=refresh_token`.
   - Coalesces concurrent refreshes (`REFRESH_COALESCE_TTL_MS = 5000`) so parallel dashboard fetches do not trigger refresh-token race failures.
4. **Bounded clock-skew guard:** Waits up to `10s` (only when `iat`/`nbf` is `<=15s` ahead of local clock) so freshly issued Supabase OAuth tokens pass API validation cleanly.
5. **Upstream target resolution:** `process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000"`.
6. **Streaming & binary passthrough:** Preserves SSE (`text/event-stream`) for `/assistant/chat/stream` and chunked audio for `/assistant/tts/stream`, plus multipart uploads for `/documents/extract-file` and `/memories/{id}/audio`.

## State & Demo Isolation

- **Authenticated portal (`/app/*`):** `PortalContext` waits for authenticated session confirmation before firing initial parallel sync (`portal-sync.ts`). All mutations update backend records and reconcile server responses (e.g., StoryWorld preserves `Generate storyboard` until scenes actually exist; Reminders prepend delivered notifications immediately; Documents preserve `extraction_provider` badge across reloads).
- **Demo portal (`/demo/*`):** Loads `src/lib/portal/demo-data.ts` strictly inside browser memory with `demoMode = true`. Zero calls reach production FastAPI or Supabase.

## Voice Client Layer

- `src/services/sarvam-adapter.ts` routes chat, SSE chat stream, Bulbul TTS, Saaras STT multipart, and Mayura translation exclusively through `/api/v1/assistant/*`.
- `src/lib/assistant/language-detect.ts` detects Unicode script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Latin) so switching language mid-conversation updates voice and UI selector automatically.
- `src/lib/assistant/briefing-audio.ts` streams Bulbul WAV audio for Pre-Call Briefing and falls back cleanly to browser `SpeechSynthesis` if unavailable.
- `src/components/assistant/VoiceSessionOverlay.tsx` manages idle, listening, processing, speaking, paused, and error states with echo-safe mic pause during playback.

## Known Minor Issues (Tracked on `main`)
- `/favicon.ico` returns `404` on `/app` reload (`icon.svg` loads `200`).
- A single `Minified React error #418` hydration text mismatch appeared once on `/login` → `/app` redirect (did not reproduce on direct `/app` reload).
- Controlled textarea inputs require real React input events (not raw DOM assignment) when automated tools fill `/app/documents`.
