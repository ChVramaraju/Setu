# Setu Web Application (`@setu/web`)

User-facing Next.js 16 application and Backend-for-Frontend (BFF) proxy for **Setu** — live at [https://setu-flame.vercel.app](https://setu-flame.vercel.app) (isolated demo at [`/demo`](https://setu-flame.vercel.app/demo)).

## Implemented Stack (Verified from `pnpm-lock.yaml`)
- **Next.js `16.5.3`** (App Router, Turbopack), **React `19.3.1`**, **TypeScript `5.9.3`**
- **Tailwind CSS `4.3.5`** with `@setu/design-tokens` Midnight Embrace theme
- **Zustand `5.1.1`**, **TanStack React Query `5.108.9`**, **Zod `4.6.7`**
- **Three.js `0.188.0`**, **GSAP `3.15.1`**, **Motion `12.43.0`**, **Lucide React `0.562.0`**
- **Testing & Lint:** **Vitest `4.1.12`**, **Testing Library `16.3.3`**, **ESLint `9.39.5`** (`13/13` files, `61/61` tests passing)

*(Note: `shadcn/ui`, `Radix UI`, `React Hook Form`, `next-intl`, `Playwright`, and `axe-core` were proposed in early planning docs and are **not installed** in the current release.)*

## Route Groups (`apps/web/src/app/`)
- **Public & Auth:** `/`, `/landing`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/enter`, `/auth/callback`
- **Authenticated Portal (`/app/*`):** `/app` (Home), `/family`, `/invite/[token]`, `/memories`, `/storyworld`, `/documents`, `/safety`, `/care`, `/briefing`, `/fun`, `/you`
- **Isolated Demo (`/demo/*`):** 11 sandbox routes backed strictly by `src/lib/portal/demo-data.ts` (zero API/DB access)
- **Server Route Handlers:** `/api/v1/[...path]` (production BFF proxy → FastAPI), `/api/auth/*` (8 GoTrue cookie handlers), legacy `/api/assistant/*`

## Application Rules
1. Keep authentication and authorization enforced by the backend/RLS; hiding a button is never access control.
2. Never expose `SARVAM_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in frontend or `NEXT_PUBLIC_*` variables.
3. Microphone and location permissions must stay explicit and visibly represented; never claim background mic operation after tab close.
4. Preserve loading, empty, error, retry, and reduced-motion states across every async view.

## Commands
```powershell
pnpm dev:web         # Local dev server (http://localhost:3000)
pnpm typecheck:web   # tsc --noEmit
pnpm lint:web        # eslint .
pnpm test:web        # vitest run
pnpm build:web       # next build
```

## Documentation Links
- [Root README](../../README.md) · [Frontend Architecture](../../docs/architecture/FRONTEND_ARCHITECTURE.md) · [Portals & Features](../../docs/product/PORTALS_AND_FEATURES.md) · [Authentication](../../docs/security/AUTHENTICATION.md) · [Local Setup](../../docs/development/LOCAL_SETUP.md) · [Production Deployment](../../docs/deployment/PRODUCTION_DEPLOYMENT.md)
