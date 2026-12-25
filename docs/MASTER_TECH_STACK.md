# Setu Master Technology Stack

**Status:** Proposed baseline. Validate versions, provider capabilities, deployment limits and compatibility before locking dependencies.

## Web
- Next.js 16, React 19, TypeScript 5.
- Tailwind CSS v4, shadcn/ui, Radix UI, Lucide React.
- Zustand for local/client state; TanStack Query for server state.
- React Hook Form and Zod for forms and validation.
- next-intl for application localisation.
- Motion for UI transitions; GSAP for choreographed sequences.
- Three.js, React Three Fiber and Drei only for justified 3D experiences.

## API and runtime
- Python 3.13, FastAPI, Uvicorn, Pydantic.
- asyncpg for PostgreSQL access where appropriate.
- HTTPX for outbound HTTP.
- Redis and ARQ for background jobs if the workload justifies the operational dependency.
- PostgreSQL as relational source of truth.
- Supabase Auth, Storage and RLS where selected.

## AI and orchestration
- Sarvam APIs for speech, translation, speech synthesis and reasoning where current APIs support the intended use.
- LangGraph only for workflows requiring stateful multi-step orchestration.
- Gemini as an additional model option where useful and approved.
- Hugging Face models for evaluated specialist tasks, not model-count padding.
- pgvector for permission-scoped semantic retrieval where needed.

## Document and media
- PyMuPDF for PDF parsing.
- A validated OCR engine and ONNX Runtime where appropriate.
- FFmpeg for media assembly/transcoding.
- Object storage for audio, images, documents and generated media.

## Automation and infrastructure
- Docker and Docker Compose for reproducible local services.
- GitHub Actions for CI.
- Vercel or equivalent for web hosting.
- Backend hosting selected after evaluating WebSocket/streaming, workers, storage and regional latency.
- n8n for selected external workflow integrations; ARQ for application-owned background jobs.
- Resend only if transactional email is required.

## Quality
- Web: Vitest, React Testing Library, Playwright, axe-core, TypeScript and lint.
- Python: Pytest, Ruff and Mypy.
- AI: task-specific evaluation sets, regression tests and human review.

## Reuse versus avoid
- Do not add a library solely because it was used in NaviSuRe.
- Financial-only libraries and workflows are not needed unless Setu acquires a justified finance feature.
- Do not duplicate job queues, migration systems, schema sources or state managers.
- Do not host large model binaries in Git; use approved model/artifact storage.
- Avoid a microservice for every feature. Keep service boundaries tied to scaling, isolation or runtime needs.

## Version policy
Pin compatible versions in lockfiles after the initial scaffold. Record upgrade decisions and test the full workspace before merging dependency changes.