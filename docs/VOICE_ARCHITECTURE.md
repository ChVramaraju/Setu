# Setu Voice Architecture

## Goal
Provide a natural, user-controlled multilingual voice experience with a coherent assistant identity.

## Session lifecycle
1. User explicitly selects Start Conversation or Push to Talk.
2. Client requests microphone permission and displays capture state.
3. Client establishes an authenticated session.
4. Audio is streamed using a transport/provider combination validated during a spike.
5. Speech recognition emits partial/final transcript events where supported.
6. Orchestrator resolves intent and permission-scoped context.
7. Response is generated, optionally translated, then synthesised.
8. Client plays audio and displays text.
9. User can interrupt, pause, mute or end; cleanup releases audio tracks and session resources.

## Required states
idle, requesting_permission, connecting, listening, transcribing, thinking, speaking, interrupted, paused, reconnecting, ended and failed.

## Privacy
- No microphone access before user action.
- Persistent visible indicator during capture.
- No background capture after session end.
- Explain browser/device lifecycle limits.
- Do not retain raw audio unless the feature requires it and user has consented.
- Separate original audio, transcript, translation and generated narration.

## Technical validation spike
Before selecting implementation:
- Confirm current Saaras streaming/batch capabilities and supported formats.
- Confirm Bulbul synthesis interface, streaming support and voice options.
- Confirm Mayura translation language pairs and limits.
- Measure end-to-end latency on representative Indian-language samples.
- Test interruption and cancellation with selected transport.
- Verify rate limits, concurrency, pricing and fallback.
- Document provider versions and date of validation.

## Fallback
If speech recognition or synthesis fails, preserve typed interaction and show a clear retry option. Never silently replace a user's original language or content.