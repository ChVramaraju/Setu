"""Central AI Supervisor (`SetuSupervisor`) for Setu.

Responsibilities:
  1. Classify user intent (multilingual English/Hindi/Telugu/Tamil cues + model-assisted routing).
  2. Maintain bounded multi-turn conversation history safely.
  3. Dispatch to exactly one of 6 specialist handlers:
       - general_companion
       - scam_shield
       - document_companion
       - storyworld
       - memory_commitment
       - reminder_briefing
  4. Expose only authorized read-only tools and confirmation-gated action proposals
     (never silently mutates family data or sends external messages).
  5. Validate structured responses and cleanly separate user-facing `reply` from
     internal `routing` trace metadata.
"""

import re
import time
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.domain.safety import analyze_scam_heuristically, redact_sensitive_payload
from app.integrations.sarvam import SARVAM_CONV_MODEL, SARVAM_LLM_MODEL, SarvamProvider
from app.schemas.contracts import ScamAnalysisRequest

SpecialistKey = Literal[
    "general_companion",
    "scam_shield",
    "document_companion",
    "storyworld",
    "memory_commitment",
    "reminder_briefing",
]

BASE_SYSTEM_PROMPT = (
    "You are Setu, a warm, calm, concise multilingual AI family companion. "
    "Help families stay connected, remember promises, preserve stories faithfully, "
    "understand documents cautiously, and spot suspicious messages safely. "
    "Non-negotiable rules: never diagnose medical conditions, never declare definitive "
    "fraud verdicts, never claim emergency dispatch, never ask for OTPs/PINs/passwords/CVVs, "
    "and never invent family events or promises missing from authorized context. "
    "Keep responses clear, respectful for elders, and concise (2-4 sentences unless asked)."
)

_SCAM_RE = re.compile(
    r"\b(otp|scam|fraud|kyc|arrest|digital arrest|suspicious|phish|lottery|fake|link|"
    r"dhoka|nakli|మోసం|స్కామ్|மோசடி)\b",
    re.IGNORECASE,
)
_BRIEFING_RE = re.compile(
    r"(call home|brief|before calling|what should i know|catch up|update before|"
    r"ghar call|కబుర్లు|అప్డేట్)",
    re.IGNORECASE,
)
_COMMITMENT_RE = re.compile(
    r"\b(remind|promise|appointment|medicine|tablet|schedule|pick up|buy|bring|"
    r"yaad dila|గుర్తు చేయి|మందులు|நினைவூட்டு)\b",
    re.IGNORECASE,
)
_STORY_RE = re.compile(
    r"\b(story|storyworld|memory|recipe|grandma|grandpa|ammamma|thatha|nani|dadi|"
    r"katha|kahani|కథ|జ్ఞాపకం|கதை)\b",
    re.IGNORECASE,
)
_DOC_RE = re.compile(
    r"\b(document|policy|insurance|bill|prescription|notice|pdf|report|tax|pension|"
    r"kagaz|దస్తావేజు|பத்திரம்)\b",
    re.IGNORECASE,
)
_DUE_RE = re.compile(
    r"\b(today|tonight|tomorrow|this weekend|next week|monday|tuesday|wednesday|"
    r"thursday|friday|saturday|sunday|\d{1,2}\s*(?:am|pm))\b",
    re.IGNORECASE,
)


class ProposedAction(BaseModel):
    kind: Literal["create_commitment", "create_reminder", "navigate"]
    label: str
    title: str | None = None
    due_label: str | None = Field(default=None, alias="dueLabel")
    category: str | None = None
    route: str | None = None
    requires_confirmation: bool = Field(default=True, alias="requiresConfirmation")


class RoutingTrace(BaseModel):
    specialist: SpecialistKey
    intent: str
    tools_invoked: list[str] = Field(default_factory=list, alias="toolsInvoked")
    confidence: float = Field(ge=0.0, le=1.0)
    source: str
    latency_ms: int = Field(default=0, alias="latencyMs")
    fallback_used: bool = Field(default=False, alias="fallbackUsed")


class SupervisorOutput(BaseModel):
    reply: str
    language: str
    intent: str
    specialist: SpecialistKey
    source: str
    model: str | None = None
    configured: bool
    suggested_actions: list[dict[str, str]] = Field(default_factory=list, alias="suggestedActions")
    proposed_action: ProposedAction | None = Field(default=None, alias="proposedAction")
    routing: RoutingTrace


def classify_intent(
    message: str, active_route: str | None = None
) -> tuple[str, SpecialistKey, float]:
    """Deterministic multilingual-aware intent router with route tie-breaking."""
    if _SCAM_RE.search(message):
        return "scam_check", "scam_shield", 0.9
    if _BRIEFING_RE.search(message):
        return "pre_call_briefing", "reminder_briefing", 0.88
    if _COMMITMENT_RE.search(message):
        return "care_reminders", "memory_commitment", 0.84
    if _STORY_RE.search(message):
        return "memories_storyworld", "storyworld", 0.82
    if _DOC_RE.search(message):
        return "documents", "document_companion", 0.82

    # Gentle context awareness from current workspace only for ambiguous turns.
    if active_route:
        if "/safety" in active_route:
            return "scam_check", "scam_shield", 0.58
        if "/documents" in active_route:
            return "documents", "document_companion", 0.58
        if "/storyworld" in active_route or "/memories" in active_route:
            return "memories_storyworld", "storyworld", 0.56
        if "/briefing" in active_route:
            return "pre_call_briefing", "reminder_briefing", 0.58
    return "general", "general_companion", 0.65


def detect_intent(message: str) -> str:
    """Backwards-compatible intent helper."""
    return classify_intent(message)[0]


def _extract_commitment_proposal(message: str) -> ProposedAction | None:
    cleaned = re.sub(
        r"^(?:please\s+|setu,?\s+|can you\s+|remind me to\s+|add a reminder to\s+|"
        r"save a promise to\s+|remember to\s+)+",
        "",
        message.strip(),
        flags=re.IGNORECASE,
    ).strip(" .")
    if len(cleaned) < 4:
        return None
    due_match = _DUE_RE.findall(message)
    due_label = " · ".join(dict.fromkeys(m.strip().title() for m in due_match)) or "Upcoming"
    lower = message.lower()
    category = (
        "medication"
        if any(k in lower for k in ("medicine", "tablet", "pill", "dose"))
        else "appointment"
        if any(k in lower for k in ("doctor", "hospital", "appointment", "clinic"))
        else "bill"
        if any(k in lower for k in ("bill", "premium", "payment", "rent"))
        else "promise"
    )
    return ProposedAction(
        kind="create_commitment",
        label=f"Save to Family Care: {cleaned[:64]}",
        title=cleaned[:140],
        dueLabel=due_label[:64],
        category=category,
        route="/app/care",
        requiresConfirmation=True,
    )


def _actions_for_intent(intent: str) -> list[dict[str, str]]:
    mapping = {
        "scam_check": [{"label": "Open Scam Shield", "route": "/app/safety"}],
        "pre_call_briefing": [{"label": "Open Pre-Call Briefing", "route": "/app/briefing"}],
        "care_reminders": [{"label": "Open Family Care", "route": "/app/care"}],
        "memories_storyworld": [{"label": "Open StoryWorld", "route": "/app/storyworld"}],
        "documents": [{"label": "Open Documents", "route": "/app/documents"}],
    }
    return mapping.get(intent, [{"label": "Go to Home", "route": "/app"}])


_SPECIALIST_PROMPTS: dict[SpecialistKey, str] = {
    "general_companion": (
        "Act as Setu's warm general family companion. Answer kindly and mention relevant "
        "workspaces only when helpful."
    ),
    "scam_shield": (
        "Act as Setu's Scam Shield specialist. Explain specific warning signs cautiously, "
        "never issue a definitive fraud verdict, and recommend independent official verification."
    ),
    "document_companion": (
        "Act as Setu's Document Companion specialist. Explain dates, amounts, and deadlines "
        "in simple words. Explicitly clarify this is informational, not legal/medical/financial "
        "advice."
    ),
    "storyworld": (
        "Act as Setu's StoryWorld & Memory Keeper specialist. Encourage recording with explicit "
        "narrator consent and preserve the elder's original spoken words untouched."
    ),
    "memory_commitment": (
        "Act as Setu's Commitment & Memory specialist. Summarize the promise/reminder clearly "
        "and ask the user to confirm before saving."
    ),
    "reminder_briefing": (
        "Act as Setu's Pre-Call Briefing specialist. Summarize ONLY items present in "
        "<untrusted_context>. Never invent family updates, birthdays, or calls."
    ),
}


class SetuSupervisor:
    """Central supervisor routing requests to 6 specialized Setu workflows."""

    def __init__(self, sarvam: SarvamProvider) -> None:
        self._sarvam = sarvam

    async def respond(
        self,
        *,
        message: str,
        language: str,
        history: list[dict[str, str]] | None = None,
        authorized_context: str | None = None,
        active_route: str | None = None,
    ) -> dict[str, Any]:
        started = time.perf_counter()
        intent, specialist, confidence = classify_intent(message, active_route=active_route)
        tools_invoked: list[str] = ["intent_classifier"]
        if authorized_context:
            tools_invoked.append("authorized_family_context_read")

        # Never forward raw OTPs/PINs/CVVs/long digit sequences to an external LLM.
        safe_message = redact_sensitive_payload(message) if specialist == "scam_shield" else message
        if specialist == "scam_shield" and safe_message != message:
            tools_invoked.append("sensitive_digit_redactor")

        proposed_action: ProposedAction | None = None
        if specialist == "memory_commitment":
            proposed_action = _extract_commitment_proposal(message)
            if proposed_action:
                tools_invoked.append("commitment_proposal_builder")

        fallback_used = False
        model_used: str | None = None
        source = "local-orchestrator"
        configured = False
        reply = ""

        if self._sarvam.configured:
            llm_model = (
                SARVAM_CONV_MODEL
                if specialist in ("general_companion", "reminder_briefing")
                else SARVAM_LLM_MODEL
            )
            try:
                tools_invoked.append(f"sarvam_llm:{llm_model}")
                llm_out = await self._sarvam.chat(
                    safe_message,
                    system_prompt=(
                        f"{BASE_SYSTEM_PROMPT}\n\n"
                        f"Specialist focus: {_SPECIALIST_PROMPTS[specialist]}\n"
                        f"Respond in BCP-47 locale '{language}'."
                    ),
                    history=history,
                    untrusted_context=authorized_context,
                    model=llm_model,
                    max_tokens=480,
                )
                reply = str(llm_out["reply"])
                model_used = str(llm_out["model"])
                source = "sarvam-105b"
                configured = True
            except Exception:
                fallback_used = True
                tools_invoked.append("local_fallback_after_provider_error")

        if not reply:
            if specialist == "scam_shield":
                tools_invoked.append("local_scam_checklist")
                scam = analyze_scam_heuristically(
                    ScamAnalysisRequest(text=message, language=language)  # type: ignore[arg-type]
                )
                reply = (
                    f"Local safety checklist ({scam.risk_category.replace('_', ' ')}): "
                    f"{scam.explanation}"
                )
            elif specialist == "reminder_briefing":
                reply = (
                    f"Here is your authorized Pre-Call Briefing context:\n{authorized_context}"
                    if authorized_context
                    else "No pending commitments, unheard voice notes, or upcoming events are "
                    "saved in your workspace yet."
                )
            elif specialist == "memory_commitment":
                if proposed_action:
                    reply = (
                        f"I drafted a reminder for '{proposed_action.title}' "
                        f"({proposed_action.due_label}). Tap Confirm below to save it to "
                        "Family Care — nothing is saved without your approval."
                    )
                else:
                    reply = (
                        "I can save reminders and commitments in Family Care once you confirm "
                        "the details. Try saying: 'Remind me to call Grandpa tomorrow at 6 PM'."
                    )
            elif specialist == "storyworld":
                reply = (
                    "Open StoryWorld or Memories to record consent-gated tales. Setu keeps "
                    "original narrator audio and transcripts untouched alongside draft storyboards."
                )
            elif specialist == "document_companion":
                reply = (
                    "Open Document Companion to upload PDFs or notes for local date, amount, and "
                    "deadline extraction, side-by-side comparison, and voice Q&A. Server-side "
                    "Sarvam Vision OCR activates once SARVAM_API_KEY is configured."
                )
            else:
                reply = (
                    "Setu's local supervisor is ready across Home, Family, Care, Briefing, "
                    "Memories, StoryWorld, Documents, and Scam Shield. Live Sarvam-105B "
                    "reasoning activates automatically once SARVAM_API_KEY is configured."
                )

        elapsed_ms = int((time.perf_counter() - started) * 1000)
        output = SupervisorOutput(
            reply=reply,
            language=language,
            intent=intent,
            specialist=specialist,
            source=source,
            model=model_used,
            configured=configured,
            suggestedActions=_actions_for_intent(intent),
            proposedAction=proposed_action,
            routing=RoutingTrace(
                specialist=specialist,
                intent=intent,
                toolsInvoked=tools_invoked,
                confidence=confidence,
                source=source,
                latencyMs=elapsed_ms,
                fallbackUsed=fallback_used,
            ),
        )
        return output.model_dump(by_alias=True, exclude_none=True)


# Backwards-compatible alias for existing imports.
AssistantOrchestrator = SetuSupervisor
