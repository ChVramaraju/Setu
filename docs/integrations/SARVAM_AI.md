# Sarvam AI Integration

Setu integrates **Sarvam AI** strictly **server-side** using `SARVAM_API_KEY` (stored only on Railway `setu-api` and `setu-worker` — never on Vercel or in browser bundles).

- **Primary production adapter:** `apps/api/app/integrations/sarvam.py` (`SarvamProvider`)
- **Standalone reusable client:** `agents/sarvam/client.py` (tested by `agents/tests/test_sarvam_adapters.py`)
- **Official reference:** [https://docs.sarvam.ai/](https://docs.sarvam.ai/)

## Integrated Services & Models

| Capability | Model ID | Endpoint | Setu Usage | Verification Status |
| --- | --- | --- | --- | :---: |
| **Saaras STT** | `saaras:v4` | `POST /speech-to-text` | Voice turns & spoken-story transcription (`or-IN` aliased to `od-IN`) | Adapter live-tested locally; prod mic **Not Prod-Verified** |
| **Bulbul TTS** | `bulbul:v4-flash` | `POST /text-to-speech` | Assistant streaming voice, Pre-Call Briefing, StoryWorld WAV narration | **Production-Verified** (`te-IN` `4203 ms`, StoryWorld WAV) |
| **Mayura Translate** | `mayura:v1` | `POST /translate` | Conversational translation (`formal`, `modern-colloquial`, `classic-colloquial`, `code-mixed`) | Wired (`POST /api/v1/assistant/translate`) |
| **Doc Translate** | `sarvam-translate:v1` | `POST /translate` | Document translation (22 languages) | Implemented |
| **Sarvam 105B (Chat)** | `sarvam-105b-conversations` | `POST /v2/chat/completions` | Low-latency multi-turn streaming chat & Telugu summaries (avoids reasoning-token truncation) | **Production-Verified** (`318 ms` first word) |
| **Sarvam 105B (Reason)** | `sarvam-105b` | `POST /v2/chat/completions` | Scam Shield risk assessment, document summary & Q&A | **Production-Verified** |
| **Sarvam Vision** | `sarvam-vision` | `POST /doc-ai/v1/job/parse` → `/status` → `/results` | Async PDF/image OCR layout lifecycle | Verified locally; **Not Prod-Verified** |

## Reliability & Performance Design
- **Persistent HTTP/TLS pooling:** `_SHARED_CLIENTS` reuses keep-alive `httpx.AsyncClient` connections (`max_keepalive_connections=20`, `max_connections=40`), saving `~200–450 ms` per turn.
- **Bounded retries with jittered backoff:** Respects `Retry-After` (capped at `10s`) with max `2` retries.
- **Chunked TTS:** Splits text into `<=950`-char sentence-safe chunks for reliable Bulbul streaming.
- **Verified Female Persona Map:** Prevents `bulbul:v4-flash`'s male default by always passing locale-matched female speaker IDs (`aparna_en_companion`, `kavitha_te_conversation`, `roopa_hi_companion`, `meenakshi_ta_narration`, `chaitra_kn_conversation`, `anagha_ml_companion`, `ishita_mr_conversational`, `pooja_gu_conversational`, `roopa_bn_conversational`, `rashmita_or_companion`). Note: `pa-IN` intentionally uses `roopa_hi_companion` (`218.2 Hz`) because `harpreet_pa_narration` measured male (`106.7 Hz`).
- **Error redaction:** Never logs API keys, raw audio bytes, OTPs, or full document bodies.
