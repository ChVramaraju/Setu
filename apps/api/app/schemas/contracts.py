import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

SupportedLocale = Literal[
    "en-IN",
    "hi-IN",
    "te-IN",
    "ta-IN",
    "kn-IN",
    "ml-IN",
    "mr-IN",
    "bn-IN",
    "gu-IN",
    "pa-IN",
]

ExtendedFamilyRole = Literal["admin", "adult", "guardian", "child", "caregiver", "trusted"]
Visibility = Literal["family", "private"]
ConsentPurposeKey = Literal[
    "voice_processing",
    "ai_assisted_features",
    "family_info_sharing",
    "notifications",
    "whatsapp_notifications",
    "voice_calling",
    "voice_cloning",
]

LOCKED_CONSENT_PURPOSES: frozenset[str] = frozenset(
    {"whatsapp_notifications", "voice_calling", "voice_cloning"}
)


class CamelModel(BaseModel):
    model_config = ConfigDict(populate_by_name=True, str_strip_whitespace=True)


class AccessibilitySettings(CamelModel):
    large_text: bool = Field(default=False, alias="largeText")
    simplified_mode: bool = Field(default=False, alias="simplifiedMode")
    reduced_motion: bool = Field(default=False, alias="reducedMotion")
    high_contrast: bool = Field(default=False, alias="highContrast")


class UpdateProfileRequest(CamelModel):
    display_name: str | None = Field(
        default=None, min_length=1, max_length=120, alias="displayName"
    )
    preferred_language: SupportedLocale | None = Field(default=None, alias="preferredLanguage")
    time_zone: str | None = Field(default=None, min_length=1, max_length=64, alias="timeZone")
    theme: Literal["dark", "light", "system"] | None = None
    accessibility: AccessibilitySettings | None = None


class CreateFamilyRequest(CamelModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    symbol: Literal["bridge", "tree", "lamp", "lotus"] = "bridge"
    default_language: SupportedLocale = Field(default="en-IN", alias="defaultLanguage")


class CreateInvitationRequest(CamelModel):
    recipient_name: str = Field(min_length=1, max_length=120, alias="recipientName")
    recipient_email: str = Field(min_length=5, max_length=320, alias="recipientEmail")
    relationship: str = Field(min_length=1, max_length=64)
    role: ExtendedFamilyRole = "adult"
    expires_in_days: int = Field(default=7, ge=1, le=30, alias="expiresInDays")

    @field_validator("recipient_email")
    @classmethod
    def validate_email_format(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not _EMAIL_RE.match(normalized):
            raise ValueError("Enter a valid email address.")
        return normalized


class UpdateMemberPermissionsRequest(CamelModel):
    can_view_shared_memories: bool | None = Field(default=None, alias="canViewSharedMemories")
    can_include_in_briefings: bool | None = Field(default=None, alias="canIncludeInBriefings")
    can_receive_safety_alerts: bool | None = Field(default=None, alias="canReceiveSafetyAlerts")
    can_manage_care_events: bool | None = Field(default=None, alias="canManageCareEvents")
    can_view_shared_documents: bool | None = Field(default=None, alias="canViewSharedDocuments")


class CreateCommitmentRequest(CamelModel):
    title: str = Field(min_length=1, max_length=240)
    requested_by: str | None = Field(default=None, max_length=120, alias="requestedBy")
    due_at: datetime | None = Field(default=None, alias="dueAt")
    due_label: str = Field(default="Upcoming", max_length=80, alias="dueLabel")
    category: Literal[
        "promise", "task", "reminder", "bill", "travel", "follow-up", "medication"
    ] = "promise"
    visibility: Visibility = "family"
    idempotency_key: str | None = Field(default=None, max_length=128, alias="idempotencyKey")


class CreateMemoryRequest(CamelModel):
    title: str = Field(min_length=1, max_length=200)
    category: Literal["story", "voice-note", "photo", "recipe", "tradition", "milestone"]
    creator_name: str = Field(min_length=1, max_length=120, alias="creatorName")
    original_language: SupportedLocale = Field(default="en-IN", alias="originalLanguage")
    original_text: str = Field(min_length=1, max_length=12_000, alias="originalText")
    translated_text: str | None = Field(default=None, max_length=12_000, alias="translatedText")
    visibility: Visibility = "family"
    tags: list[str] = Field(default_factory=list, max_length=20)


class CreateStoryRequest(CamelModel):
    title: str = Field(min_length=1, max_length=200)
    narrator_name: str = Field(min_length=1, max_length=120, alias="narratorName")
    original_language: SupportedLocale = Field(default="en-IN", alias="originalLanguage")
    original_transcript: str = Field(min_length=1, max_length=20_000, alias="originalTranscript")
    english_translation: str | None = Field(
        default=None, max_length=20_000, alias="englishTranslation"
    )
    consent_recorded: Literal[True] = Field(alias="consentRecorded")
    visibility: Visibility = "family"


class ScamAnalysisRequest(CamelModel):
    text: str | None = Field(default=None, max_length=8000)
    url: str | None = Field(default=None, max_length=1000)
    sender: str | None = Field(default=None, max_length=120)
    channel: Literal["sms", "phone", "email", "web", "unknown"] = "unknown"
    screenshot_file_name: str | None = Field(
        default=None, max_length=255, alias="screenshotFileName"
    )
    language: SupportedLocale = "en-IN"


class ScamAnalysisResponse(CamelModel):
    risk_category: Literal[
        "low_risk", "needs_attention", "high_risk", "unable_to_determine"
    ] = Field(alias="riskCategory")
    confidence: float = Field(default=0.6, ge=0.0, le=1.0)
    indicators: list[str]
    explanation: str
    safe_next_steps: list[str] = Field(alias="safeNextSteps")
    analysis_source: Literal["sarvam-105b", "local-heuristic", "illustrative-demo"] = Field(
        alias="analysisSource"
    )


ALLOWED_UPLOAD_MIMES: frozenset[str] = frozenset(
    {
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/webp",
        "text/plain",
        "text/csv",
    }
)


class DocumentUploadRequest(CamelModel):
    file_name: str = Field(min_length=1, max_length=255, alias="fileName")
    mime_type: str = Field(alias="mimeType")
    size_bytes: int = Field(gt=0, le=26_214_400, alias="sizeBytes")
    family_id: str | None = Field(default=None, alias="familyId")
    category: Literal[
        "insurance",
        "medical",
        "prescription",
        "bank",
        "pension",
        "utility",
        "identity",
        "notice",
        "general",
    ] = "general"
    visibility: Visibility = "private"


class ConsentUpdateRequest(CamelModel):
    granted: bool


class PrivacyPreferencesRequest(CamelModel):
    profile_visibility: Visibility | None = Field(default=None, alias="profileVisibility")
    allow_authorized_search: bool | None = Field(default=None, alias="allowAuthorizedSearch")
    allow_pre_call_context: bool | None = Field(default=None, alias="allowPreCallContext")
    share_safety_alerts_with_trusted: bool | None = Field(
        default=None, alias="shareSafetyAlertsWithTrusted"
    )
    approved_location_reminders: bool | None = Field(
        default=None, alias="approvedLocationReminders"
    )


class AssistantChatTurn(CamelModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class AssistantChatRequest(CamelModel):
    session_id: str | None = Field(default=None, alias="sessionId")
    message: str = Field(min_length=1, max_length=4000)
    language: SupportedLocale = "en-IN"
    detected_speech_language: str | None = Field(default=None, alias="detectedSpeechLanguage")
    family_id: str | None = Field(default=None, alias="familyId")
    active_route: str | None = Field(default=None, max_length=120, alias="activeRoute")
    history: list[AssistantChatTurn] = Field(default_factory=list, max_length=12)


class VoiceSessionCreateRequest(CamelModel):
    locale: SupportedLocale = "en-IN"
    family_id: str | None = Field(default=None, alias="familyId")


class VoiceSessionUpdateRequest(CamelModel):
    state: Literal[
        "idle",
        "listening",
        "processing",
        "speaking",
        "paused",
        "interrupted",
        "error",
        "disconnected",
    ]


class AssistantTtsRequest(CamelModel):
    text: str = Field(min_length=1, max_length=2500)
    language: SupportedLocale = "en-IN"
    speaker: str | None = Field(default=None, max_length=64)
    pace: float = Field(default=0.96, ge=0.5, le=2.0)
    codec: Literal["wav", "mp3"] = "wav"
    sample_rate: Literal[16000, 24000] = Field(default=24000, alias="sampleRate")


class AssistantTranslateRequest(CamelModel):
    text: str = Field(min_length=1, max_length=8000)
    source_language: SupportedLocale = Field(alias="sourceLanguage")
    target_language: SupportedLocale = Field(alias="targetLanguage")
    mode: Literal[
        "formal", "modern-colloquial", "classic-colloquial", "code-mixed", "colloquial"
    ] = "formal"
    model: Literal["mayura:v1", "sarvam-translate:v1"] = "mayura:v1"


class DeletionRequestBody(CamelModel):
    scope: Literal["account", "family_data", "voice_assets", "documents"] = "account"
    reason: str | None = Field(default=None, max_length=500)


class CreateTrustedContactRequest(CamelModel):
    contact_name: str = Field(min_length=1, max_length=120, alias="contactName")
    relation_label: str = Field(min_length=1, max_length=64, alias="relationLabel")
    phone_number: str = Field(min_length=6, max_length=32, alias="phoneNumber")
    is_emergency_ref: bool = Field(default=False, alias="isEmergencyRef")


class UpdateFamilyRequest(CamelModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    symbol: Literal["bridge", "tree", "lamp", "lotus"] | None = None
    default_language: SupportedLocale | None = Field(default=None, alias="defaultLanguage")


class UpdateInvitationStatusRequest(CamelModel):
    status: Literal["revoked"]


class AcceptInvitationRequest(CamelModel):
    token: str = Field(min_length=16, max_length=128)


class CreateMessageRequest(CamelModel):
    kind: Literal["text", "voice", "announcement"] = "text"
    original_language: SupportedLocale = Field(default="en-IN", alias="originalLanguage")
    original_content: str = Field(min_length=1, max_length=8000, alias="originalContent")
    translated_content: str | None = Field(default=None, max_length=8000, alias="translatedContent")


class UpdateCommitmentRequest(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    requested_by: str | None = Field(default=None, max_length=120, alias="requestedBy")
    due_at: datetime | None = Field(default=None, alias="dueAt")
    due_label: str | None = Field(default=None, max_length=80, alias="dueLabel")
    category: (
        Literal["promise", "task", "reminder", "bill", "travel", "follow-up", "medication"] | None
    ) = None
    visibility: Visibility | None = None


class CommitmentStatusUpdateRequest(CamelModel):
    status: Literal["pending", "completed", "cancelled", "rescheduled"]


class CreateEventRequest(CamelModel):
    title: str = Field(min_length=1, max_length=240)
    event_date: str = Field(min_length=10, max_length=32, alias="eventDate")
    date_label: str = Field(default="Upcoming", max_length=80, alias="dateLabel")
    category: Literal[
        "birthday", "anniversary", "appointment", "gathering", "reminder", "celebration"
    ]
    visibility: Visibility = "family"
    notes: str | None = Field(default=None, max_length=1000)


class CreateReminderRequest(CamelModel):
    title: str = Field(min_length=1, max_length=240)
    schedule_label: str = Field(default="Once", max_length=80, alias="scheduleLabel")
    channel: Literal["in-app", "push"] = "in-app"
    category: Literal["medication", "appointment", "birthday", "bill", "general"] = "general"
    enabled: bool = True
    next_trigger_at: datetime | None = Field(default=None, alias="nextTriggerAt")


class UpdateMemoryRequest(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    translated_text: str | None = Field(default=None, max_length=12_000, alias="translatedText")
    visibility: Visibility | None = None
    favorite: bool | None = None
    tags: list[str] | None = Field(default=None, max_length=20)


class UpdateStoryRequest(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    english_translation: str | None = Field(
        default=None, max_length=20_000, alias="englishTranslation"
    )
    storyboard_approved: bool | None = Field(default=None, alias="storyboardApproved")
    visibility: Visibility | None = None


class ShareSafetyAnalysisRequest(CamelModel):
    family_id: str = Field(alias="familyId")
    shared_with_user_id: str = Field(alias="sharedWithUserId")
    note: str | None = Field(default=None, max_length=400)


class DocumentExtractLocalRequest(CamelModel):
    file_name: str = Field(min_length=1, max_length=255, alias="fileName")
    text: str = Field(min_length=1, max_length=32_000)
    summary_language: SupportedLocale = Field(default="en-IN", alias="summaryLanguage")


class DocumentQuestionRequest(CamelModel):
    question: str = Field(min_length=1, max_length=1000)
    language: SupportedLocale = "en-IN"


class DocumentCompareRequest(CamelModel):
    document_a_id: str = Field(alias="documentAId")
    document_b_id: str = Field(alias="documentBId")


class CreateRelationshipRequest(CamelModel):
    from_member_id: str = Field(alias="fromMemberId")
    to_member_id: str = Field(alias="toMemberId")
    relation_type: str = Field(min_length=1, max_length=64, alias="relationType")


class CreateConversationRequest(CamelModel):
    family_id: str | None = Field(default=None, alias="familyId")
    kind: Literal["family_channel", "direct", "assistant_thread"] = "assistant_thread"
    title: str | None = Field(default=None, max_length=160)
    visibility: Visibility = "private"


class AddConversationMemberRequest(CamelModel):
    user_id: str = Field(alias="userId")


class CreateVoiceAssetRequest(CamelModel):
    family_id: str | None = Field(default=None, alias="familyId")
    mime_type: str = Field(min_length=3, max_length=100, alias="mimeType")
    size_bytes: int = Field(gt=0, le=26_214_400, alias="sizeBytes")
    duration_ms: int | None = Field(default=None, ge=0, alias="durationMs")
    file_name: str = Field(default="voice.webm", min_length=1, max_length=255, alias="fileName")
    consent_confirmed: Literal[True] = Field(alias="consentConfirmed")


class CreateTranscriptRequest(CamelModel):
    provider: str = Field(min_length=1, max_length=80)
    model_version: str | None = Field(default=None, max_length=80, alias="modelVersion")
    detected_language: SupportedLocale = Field(alias="detectedLanguage")
    text: str = Field(min_length=1, max_length=20_000)
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)


class CreateTranslationVersionRequest(CamelModel):
    source_table: Literal["messages", "memories", "stories", "documents"] = Field(
        alias="sourceTable"
    )
    source_id: str = Field(alias="sourceId")
    target_language: SupportedLocale = Field(alias="targetLanguage")
    translated_text: str = Field(min_length=1, max_length=20_000, alias="translatedText")
    provider: str = Field(default="mayura:v1", min_length=1, max_length=80)
    model_version: str | None = Field(default=None, max_length=80, alias="modelVersion")


class CreateMemoryAssetRequest(CamelModel):
    asset_kind: Literal["image", "audio", "document"] = Field(alias="assetKind")
    file_name: str = Field(min_length=1, max_length=255, alias="fileName")
    mime_type: str = Field(min_length=3, max_length=100, alias="mimeType")
    size_bytes: int = Field(gt=0, le=26_214_400, alias="sizeBytes")


class CreateStorySceneRequest(CamelModel):
    scene_order: int = Field(ge=0, alias="sceneOrder")
    title: str = Field(min_length=1, max_length=200)
    caption: str = Field(min_length=1, max_length=2000)
    ai_labelled: bool = Field(default=True, alias="aiLabelled")


class UpdateStorySceneRequest(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    caption: str | None = Field(default=None, min_length=1, max_length=2000)
    approved: bool | None = None


class CreateCommitmentEventNoteRequest(CamelModel):
    event_type: Literal[
        "created", "updated", "rescheduled", "completed", "cancelled", "reopened"
    ] = Field(alias="eventType")
    note: str | None = Field(default=None, max_length=500)
