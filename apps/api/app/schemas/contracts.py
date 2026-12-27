from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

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
    recipient_email: str = Field(min_length=3, max_length=320, alias="recipientEmail")
    relationship: str = Field(min_length=1, max_length=64)
    role: ExtendedFamilyRole = "adult"
    expires_in_days: int = Field(default=7, ge=1, le=30, alias="expiresInDays")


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
    screenshot_file_name: str | None = Field(
        default=None, max_length=255, alias="screenshotFileName"
    )
    language: SupportedLocale = "en-IN"


class ScamAnalysisResponse(CamelModel):
    risk_category: Literal[
        "low_risk", "needs_attention", "high_risk", "unable_to_determine"
    ] = Field(alias="riskCategory")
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


class AssistantChatRequest(CamelModel):
    session_id: str | None = Field(default=None, alias="sessionId")
    message: str = Field(min_length=1, max_length=4000)
    language: SupportedLocale = "en-IN"
    family_id: str | None = Field(default=None, alias="familyId")


# Re-export marker to keep linter calm if EmailStr is added in a future PR.
_ = EmailStr
