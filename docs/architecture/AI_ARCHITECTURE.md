# AI Architecture

Setu presents **one coherent companion**. Internally, `SetuSupervisor` (`apps/api/app/integrations/orchestrator.py`) orchestrates deterministic intent routing, language locking, untrusted-data framing, safety checks, confirmation-gated proposals, and Sarvam AI provider calls.

## `SetuSupervisor` Flow

```mermaid
%%{init: {'theme': 'base', 'themeVariables': {'primaryColor': '#10243A', 'primaryTextColor': '#F3E7D4', 'primaryBorderColor': '#D6A45F', 'lineColor': '#D6A45F', 'secondaryColor': '#1C344B', 'tertiaryColor': '#081522'}}}%%
flowchart LR
    In["User Turn<br/>(text or Saaras STT)"] --> Lang["Script & Locale Detection<br/>(resolve_turn_language)"]
    Lang --> Redact["Safety Redaction<br/>(redact_sensitive_payload)"]
    Redact --> Router["classify_intent()<br/>(multilingual regex + route tie-break)"]
    Router --> S1["general_companion"]
    Router --> S2["scam_shield"]
    Router --> S3["document_companion"]
    Router --> S4["storyworld"]
    Router --> S5["memory_commitment"]
    Router --> S6["reminder_briefing"]
    S1 & S2 & S3 & S4 & S5 & S6 --> LLM["Sarvam 105B<br/>(sarvam-105b-conversations / sarvam-105b)"]
    LLM --> Out["SupervisorOutput<br/>reply + proposedAction + routing trace"]
    Out --> TTS["Bulbul v4 Flash TTS<br/>(locale-matched female speaker)"]
```

## Internal Specialists (`6`)

| Specialist | Trigger Cues (Multilingual) | Output & Side Effects |
| --- | --- | --- |
| `general_companion` | Default warm conversation | Brief 2–4 sentence elder-friendly reply in caller's script |
| `scam_shield` | `otp`, `scam`, `kyc`, `arrest`, `phish`, `ठगी`, `మోసం`, `மோசடி`, `ಮೋಸ`, `വഞ്ചന`, etc. | Cautious warning signals, OTP redaction, official-channel advice |
| `document_companion` | `document`, `policy`, `bill`, `prescription`, `pdf`, `दस्तावेज़`, `దస్తావేజు`, etc. | Plain-language guidance + link to `/app/documents` |
| `storyworld` | `story`, `recipe`, `ammamma`, `thatha`, `katha`, `కథ`, `कहानी`, `கதை`, etc. | Faithful preservation guidance + StoryWorld route proposal |
| `memory_commitment` | `remind`, `promise`, `medicine`, `appointment`, `याद दिला`, `గుర్తు చేయి`, etc. | Confirmation-gated `ProposedAction` (`requiresConfirmation: true`) — never silently mutates DB |
| `reminder_briefing` | `call home`, `brief`, `before calling`, `catch up`, `కబుర్లు`, etc. | Grounded summary of pending authorized family items |

## Prompt-Injection & Safety Guardrails

- **Untrusted context envelope:** Family context, uploaded documents, URLs, and transcripts are placed inside `<untrusted_context>` user-role blocks — never concatenated into system instructions.
- **Hard policy rules in `BASE_SYSTEM_PROMPT`:**
  - Never diagnose medical conditions.
  - Never declare definitive fraud verdicts.
  - Never claim emergency dispatch.
  - Never ask for OTPs, PINs, passwords, or CVVs.
  - Never invent family events or promises missing from authorized context.
- **Honest fallback labeling:** When `SARVAM_API_KEY` is absent or upstream times out, responses explicitly set `fallbackUsed: true` and report the local heuristic source (`local-heuristic` / `local-extraction` / `motion-illustrated-fallback`).

## Verified Model Stack (`apps/api/app/integrations/sarvam.py`)

| Constant | Model ID | Endpoint | Usage |
| --- | --- | --- | --- |
| `SAARAS_MODEL` | `saaras:v4` | `POST /speech-to-text` | Speech-to-text transcription (`or-IN` aliased to `od-IN`) |
| `BULBUL_MODEL` | `bulbul:v4-flash` | `POST /text-to-speech` | Streaming TTS & StoryWorld narration with verified female speaker per locale |
| `MAYURA_MODEL` | `mayura:v1` | `POST /translate` | Conversational translation (`formal`, `modern-colloquial`, `classic-colloquial`, `code-mixed`) |
| `SARVAM_TRANSLATE_MODEL` | `sarvam-translate:v1` | `POST /translate` | Document translation (22 languages) |
| `SARVAM_CONV_MODEL` | `sarvam-105b-conversations` | `POST /v2/chat/completions` | Low-latency multi-turn chat & Telugu summary (avoids reasoning-token truncation) |
| `SARVAM_LLM_MODEL` | `sarvam-105b` | `POST /v2/chat/completions` | Structured reasoning, Scam Shield, document summary/Q&A |
| Vision Doc AI | `sarvam-vision` | `POST /doc-ai/v1/job/parse` | Async PDF/image OCR layout lifecycle |

### Female Voice Persona Selection
`bulbul:v4-flash` defaults to a deep male voice if `speaker` is omitted and rejects legacy `bulbul:v3` short names. Setu enforces `resolve_female_speaker()` using live-tested female IDs (`F0 >= 198 Hz`), e.g. `aparna_en_companion` (`en-IN`), `kavitha_te_conversation` (`te-IN`), `roopa_hi_companion` (`hi-IN`, `pa-IN`), `meenakshi_ta_narration` (`ta-IN`), `chaitra_kn_conversation` (`kn-IN`), `anagha_ml_companion` (`ml-IN`), `ishita_mr_conversational` (`mr-IN`), `pooja_gu_conversational` (`gu-IN`), `roopa_bn_conversational` (`bn-IN`), and `rashmita_or_companion` (`od-IN`).

## Known Minor Observation
- When an uploaded document contained only a short title (no body text), `sarvam-105b` echoed the literal tag name `<untrusted_context>` in its reply. Tracked in the post-deployment polish backlog.

See [docs/integrations/SARVAM_AI.md](../integrations/SARVAM_AI.md) and `agents/sarvam/client.py` (standalone reusable adapter package tested by `agents/tests/test_sarvam_adapters.py`).
