from typing import Any

from app.domain.safety import analyze_scam_heuristically
from app.integrations.sarvam import SarvamProvider
from app.schemas.contracts import ScamAnalysisRequest

SYSTEM_PROMPT = (
    "You are Setu, a warm, calm, multilingual AI family companion. "
    "Help families stay connected, remember promises, understand documents cautiously, "
    "and spot suspicious messages without claiming definitive medical diagnoses or fraud verdicts."
)


def detect_intent(message: str) -> str:
    lower = message.lower()
    if any(k in lower for k in ("otp", "scam", "fraud", "kyc", "arrest", "suspicious", "phish")):
        return "scam_check"
    if any(k in lower for k in ("call home", "brief", "before calling", "what should i know")):
        return "pre_call_briefing"
    if any(k in lower for k in ("remind", "promise", "appointment", "medicine", "schedule")):
        return "care_reminders"
    if any(k in lower for k in ("story", "storyworld", "memory", "recipe", "grandma")):
        return "memories_storyworld"
    if any(k in lower for k in ("document", "policy", "insurance", "bill", "prescription")):
        return "documents"
    return "general"


class AssistantOrchestrator:
    """Central single-assistant orchestrator routing intents cleanly with honest fallbacks."""

    def __init__(self, sarvam: SarvamProvider) -> None:
        self._sarvam = sarvam

    async def respond(
        self,
        *,
        message: str,
        language: str,
        authorized_context: str | None = None,
    ) -> dict[str, Any]:
        intent = detect_intent(message)

        if self._sarvam.configured:
            llm_out = await self._sarvam.chat(
                message,
                system_prompt=f"{SYSTEM_PROMPT} Respond in BCP-47 locale '{language}'.",
                untrusted_context=authorized_context,
            )
            return {
                "reply": llm_out["reply"],
                "language": language,
                "intent": intent,
                "source": "sarvam-105b",
                "model": llm_out["model"],
                "configured": True,
                "suggestedActions": _actions_for_intent(intent),
            }

        # Deterministic local fallback — never claims Sarvam generated this reply.
        if intent == "scam_check":
            scam = analyze_scam_heuristically(
                ScamAnalysisRequest(text=message, language=language)  # type: ignore[arg-type]
            )
            reply = (
                f"Local safety checklist ({scam.risk_category.replace('_', ' ')}): "
                f"{scam.explanation}"
            )
        elif intent == "pre_call_briefing":
            reply = (
                f"Pre-Call Briefing context from your workspace: {authorized_context}"
                if authorized_context
                else "No pending commitments, unheard voice notes, or upcoming events are saved "
                "in your workspace yet."
            )
        elif intent == "care_reminders":
            reply = (
                "I can save reminders and commitments in Family Care once you confirm the details. "
                "Live conversational AI extraction activates once SARVAM_API_KEY is configured."
            )
        elif intent == "memories_storyworld":
            reply = (
                "Open Memories or StoryWorld to record consent-gated tales while keeping original "
                "audio untouched."
            )
        elif intent == "documents":
            reply = (
                "Upload private documents in Document Companion for local date and amount "
                "extraction. Server-side OCR awaits provider configuration."
            )
        else:
            reply = (
                "Setu's local orchestrator is running cleanly. Live Sarvam-105B reasoning "
                "activates automatically once SARVAM_API_KEY is configured server-side."
            )

        return {
            "reply": reply,
            "language": language,
            "intent": intent,
            "source": "local-orchestrator",
            "configured": False,
            "suggestedActions": _actions_for_intent(intent),
        }


def _actions_for_intent(intent: str) -> list[dict[str, str]]:
    mapping = {
        "scam_check": [{"label": "Open Scam Shield", "route": "/app/safety"}],
        "pre_call_briefing": [{"label": "Open Pre-Call Briefing", "route": "/app/briefing"}],
        "care_reminders": [{"label": "Open Family Care", "route": "/app/care"}],
        "memories_storyworld": [{"label": "Open StoryWorld", "route": "/app/storyworld"}],
        "documents": [{"label": "Open Documents", "route": "/app/documents"}],
    }
    return mapping.get(intent, [{"label": "Go to Home", "route": "/app"}])
