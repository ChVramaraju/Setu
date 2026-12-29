# Setu — Judge & Evaluation Guide

Welcome! This guide lets hackathon judges and technical evaluators explore **Setu** (*Every generation. Every connection. Every memory.*) in **5–10 minutes** without developer assistance.

---

## Quick Access Links

| Experience | URL | Sign-In Required? |
| --- | --- | :---: |
| **Public Landing & Intro** | [https://setu-flame.vercel.app](https://setu-flame.vercel.app) *(auto-transitions `/` → `/landing`)* | No |
| **Isolated Interactive Demo** | [https://setu-flame.vercel.app/demo](https://setu-flame.vercel.app/demo) | **No** *(browser-isolated sample family)* |
| **Authenticated Production Portal** | [https://setu-flame.vercel.app/login](https://setu-flame.vercel.app/login) → `/app` | Yes *(dedicated demo account or own sign-in)* |
| **Live Backend Health / Readiness** | [`/health/live`](https://setu-api-production-2cac4a1a.up.railway.app/health/live) · [`/health/ready`](https://setu-api-production-2cac4a1a.up.railway.app/health/ready) | No |
| **Live Capabilities (via BFF)** | [`/api/v1/system/capabilities`](https://setu-flame.vercel.app/api/v1/system/capabilities) | No |

**Supported Browsers:** Latest desktop or mobile Chrome, Edge, Safari, or Firefox (HTTPS required for microphone capture; speaker/audio output recommended for Bulbul TTS and StoryWorld narration).

---

## Dedicated Judge Account Status

> **Status: `NOT YET CREATED / REQUIRES OWNER ACTION`**
> - Read-only inspection of `setu-dev` stopped because the Supabase Dashboard session expired (`SUPABASE_LOGIN_REQUIRED`), so we could not verify whether a dedicated judge account already exists.
> - **No personal account** (owner or family member) is shared here, and **no invented email address** was registered.
> - In the meantime, judges can explore **every portal layout and sample workflow immediately at [`/demo`](https://setu-flame.vercel.app/demo)** with zero login and complete isolation from production data.

### Safe Setup Steps for Repository Owner (to Provision a Dedicated Production Judge Account)
1. Provide a dedicated, accessible evaluation email address (not a personal or family email).
2. In Supabase `setu-dev` → **Authentication → Users → Add User**, create the judge user with email + strong temporary password (mark email confirmed if testing without Resend).
3. Sign in once as that judge account at `https://setu-flame.vercel.app/login` and create a **brand-new isolated family** (e.g., `Setu Evaluation Family`) populated with synthetic stories/bills only.
4. Assign non-privileged member role if inviting secondary viewers (`adult`, **not** `admin` of any real family circle). Confirm RLS prevents seeing any existing real family data.
5. Share the email and temporary password **privately via hackathon submission portal** — **never commit them to GitHub or this repository**.

---

## Recommended 5–10 Minute Evaluation Sequence

Use **authenticated `/app/*`** when evaluating live Sarvam AI, Redis worker jobs, and Supabase persistence; use **`/demo/*`** for immediate zero-login exploration.

### Minute 0–1 — Brand Experience & Portal Entry
1. Open [https://setu-flame.vercel.app](https://setu-flame.vercel.app). Watch the **Midnight Embrace** intro bridge animation transition cleanly to `/landing`.
2. Notice the calm navigation (**Why Setu**, **How It Works**, **Features**, **Stories**, **Safety**).
3. Click **Enter Setu** (or go to [`/demo`](https://setu-flame.vercel.app/demo) directly for sample mode).

### Minute 1–2 — Home Portal & Pre-Call Briefing (`/app` or `/demo`)
- What you see: Four-destination navigation (**Home**, **Family**, **Memories**, **You**), upcoming family events/commitments, **Pre-Call Briefing** card, and persistent **Talk to Setu** assistant trigger.
- Try clicking **Pre-Call Briefing** (`/app/briefing`): confirm it summarizes authorized family items (promises, events, stories) without inventing facts.

### Minute 2–3 — Family Connect (`/app/family` or `/demo/family`)
- Observe the interactive **Family Constellation** graph, member roles (`admin`, `adult`, etc.), and invitation management.
- Explain why RBAC is enforced in PostgreSQL RLS (hiding buttons in UI is never the security boundary).

### Minute 3–5 — Live Multilingual Assistant (`Talk to Setu`) *(Live `/app` only)*
1. Click **Talk to Setu**.
2. Type (or paste) this Telugu greeting:
   ```text
   నమస్కారం సేతు, ఎలా ఉన్నావు?
   ```
3. **Expected outcome:**
   - Language detector auto-switches to **`TE` (`తెలుగు — Telugu`)**.
   - **Sarvam 105B** streams a warm, concise reply in native Telugu script (`~318 ms` first word measured in production).
   - **Bulbul v4 Flash** plays a warm **female** Telugu voice response (`~4.2 s` first audio measured; speaker `kavitha_te_conversation`).
4. Try switching to Hindi (`नमस्ते सेतु, घर कॉल करने से पहले क्या ध्यान रखूं?`) or English (`What should I know before calling home?`).

### Minute 5–6 — Smart Document Companion (`/app/documents`) *(Live `/app` only)*
1. Enter title `Sample-Utility-Bill` and **type/paste** into the document text box:
   ```text
   BESCOM Electricity Bill
   Bill Date: 25 Jan 2027
   Total Amount Due: Rs 2,450
   Consumer Number: 0000123456
   ```
2. Click upload/extract.
3. **Expected outcome:**
   - Card displays badge **`UTILITY · PRIVATE · SARVAM-105B`**.
   - Extracted fields include `Date: 25 Jan 2027`, `Amount: Rs 2,450`, consumer `0000123456`, plain-language summary, and advisor questions.
   - Ask `"What is the amount due?"` → grounded reply `"Rs 2,450"`.
   - Click download → short-lived private signed URL (not publicly accessible).
   - Refresh the page → record and **`SARVAM-105B`** badge persist. Clean up using **Delete**.

### Minute 6–7 — Scam Shield (`/app/safety`)
1. Paste this synthetic phishing test message:
   ```text
   URGENT: KYC expired! Share OTP 123456 immediately at http://fake-bank.invalid
   ```
2. **Expected outcome:**
   - Risk classification: **`HIGH RISK`** (`sarvam-105b`, cautious non-verdict disclaimer).
   - OTP `123456` is automatically masked as **`[REDACTED]`** before storage or LLM submission.
   - Safe next steps guide the user to verify independently through official channels. Delete test entry when done.

### Minute 7–9 — StoryWorld (`/app/storyworld`)
1. Create a short synthetic story (check narrator consent box):
   ```text
   Ammamma always woke up before sunrise to light the brass lamp. Every Sankranti our cousins gathered on the porch to hear her stories.
   ```
2. Click **Process** → watch `Saaras` / `Sarvam 105B` / `Motion-Illustrated` steps complete (`3` faithful scenes preserving narrator words).
3. Click **Retry / Generate Narration (Bulbul)** → Railway `setu-worker` synthesizes WAV narration via `bulbul:v4-flash`, stores it privately in `setu-storyworld`, and marks **`COMPLETED · BULBUL:V4-FLASH`**.
4. Click **Play storybook** → listen to private signed WAV narration synchronized with scenes.
5. Delete the synthetic test story when finished.

### Minute 9–10 — Reminders, Privacy & Family Isolation (`/app/care`, `/app/you`)
- On `/app/care`, create a synthetic reminder, reload to confirm PostgreSQL persistence, then delete it.
- On `/app/you`, inspect language/accessibility toggles (`large_text`, `simplified_mode`), consent records, and data export/deletion request controls.
- Confirm privacy posture: 36 tables with RLS, 4 private Storage buckets, zero `service_role` keys in production.

---

## Important Limitations (Disclosed Honestly)

- **StoryWorld media:** Uses **motion-illustrated fallback scenes** (curated artwork + captions + Bulbul narration), **not generated video**.
- **Locked capabilities:** `whatsapp_notifications`, `voice_calling`, and `voice_cloning` are intentionally disabled.
- **No medical/legal/emergency claims:** Scam Shield gives cautious warning signals (not definitive fraud verdicts); Document Companion is not medical/legal advice; Setu is not emergency dispatch.
- **Not yet production-verified:** Live spoken microphone `Saaras` STT, scanned-image/PDF `Sarvam Vision` OCR in production, and email delivery (`RESEND_API_KEY` unset).
- **Demo mode vs. live mode:** `/demo/*` uses browser-only sample data and never touches live Supabase or Sarvam AI.

---

## Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| Redirected to `/login` when visiting `/app` | No active session cookie | Sign in at `/login` or use [`/demo`](https://setu-flame.vercel.app/demo) |
| First API call takes `~1–2 s` | Serverless / container cold start | Wait briefly and retry; `/health/ready` should return `200` |
| Audio does not auto-play | Browser autoplay restriction | Click the Play control inside the assistant or storybook player |
| Pasted text missing on `/app/documents` | Browser autofill bypassed React input event | Type or Ctrl+V manually into the document textarea |
| `404` on `/favicon.ico` in DevTools | Known minor backlog item (`icon.svg` is `200`) | Safe to ignore during evaluation |
