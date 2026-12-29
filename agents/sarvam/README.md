# Sarvam AI Server-Side Integration Adapters

**Branch:** `sanjay/ai-ml`  
**Docs Validated:** https://docs.sarvam.ai/ (checked **2026-12-27**)

## Active Model Mapping

| Capability | Model | Endpoint | Auth Header |
| :--- | :--- | :--- | :--- |
| Speech-to-Text (Saaras) | `saaras:v4` | `POST https://api.sarvam.ai/speech-to-text` | `api-subscription-key` |
| Text-to-Speech (Bulbul) | `bulbul:v4-flash` | `POST https://api.sarvam.ai/text-to-speech` | `api-subscription-key` |
| Translation (Mayura) | `mayura:v1` | `POST https://api.sarvam.ai/translate` | `api-subscription-key` |
| Reasoning (Sarvam 105B) | `sarvam-105b` | `POST https://api.sarvam.ai/v2/chat/completions` | `api-subscription-key` |

Deprecated `sarvam-m` (24B) is intentionally excluded.

## Testing

- **Unit tests (mocked transport, zero network needed):** `test_sarvam_adapters.py`
- **Live smoke tests:** **BLOCKED BY CREDENTIALS** (`SARVAM_API_KEY` not yet configured). Never label mocked unit tests or browser fallbacks as live Sarvam verification.
