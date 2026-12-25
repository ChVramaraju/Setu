# Setu Voice Service

This service owns real-time voice-session transport and coordination. It works with the API and AI integrations; it is not a separate user-facing assistant.

## Responsibilities
- Authenticated voice-session lifecycle.
- Audio ingress/egress and streaming transport.
- Session state, cancellation and disconnect handling.
- Coordination with speech recognition and speech synthesis adapters.
- Transcript/event delivery to the web application.
- Interruption and turn-taking support where the selected providers and transport permit it.
- Session observability without recording unnecessary sensitive audio.

## Safety and lifecycle
- Microphone capture is initiated and controlled by the user in the client.
- Display a clear listening/recording indicator.
- Validate user identity and family context before session creation.
- Handle browser suspension, network loss and provider timeouts honestly.
- Never claim that a browser microphone remains active after the client closes.

## Contract dependencies
Coordinate audio formats, event names, authentication, transcript payloads and provider capabilities with Sanjith and Sanjay before implementation.
