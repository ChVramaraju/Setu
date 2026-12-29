import type { SupportedLocale } from "@setu/shared-types";

/**
 * Authoritative typed frontend-to-backend API contracts for Setu.
 * Defines request/response shapes, pagination, error envelopes, and permission
 * metadata for all 20 planned backend domains without fabricating live APIs.
 */

export type AsyncResourceStatus = "idle" | "loading" | "success" | "empty" | "error";

export type FamilyPermissionScope =
  | "auth:required"
  | "family:read"
  | "family:member"
  | "family:admin"
  | "guardian:only"
  | "owner:private";

export interface ApiErrorEnvelope {
  code: string;
  message: string;
  status: number;
  retryable: boolean;
  details?: Record<string, string>;
}

export interface ApiResponse<T> {
  ok: boolean;
  data: T | null;
  error: ApiErrorEnvelope | null;
  adapter: "local" | "demo" | "remote";
  requestId?: string;
}

export interface PaginationParams {
  cursor?: string;
  limit?: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  nextCursor: string | null;
  totalEstimate: number;
}

export interface ContractDescriptor {
  domain: string;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  auth: "required" | "optional";
  permission: FamilyPermissionScope;
  status: "ready-for-backend" | "server-proxy-ready" | "capability-locked";
}

// 1. User Profile
export interface UserProfileContract {
  id: string;
  displayName: string;
  email: string;
  photoUrl?: string;
  preferredLanguage: SupportedLocale;
  timeZone: string;
  theme: "dark" | "light" | "system";
  accessibility: {
    largeText: boolean;
    simplifiedMode: boolean;
    reducedMotion: boolean;
    highContrast: boolean;
  };
  updatedAt: string;
}
export type UpdateUserProfileRequest = Partial<Omit<UserProfileContract, "id" | "email" | "updatedAt">>;

// 2. Family
export interface FamilyContract {
  id: string;
  name: string;
  description?: string;
  symbol: "bridge" | "tree" | "lamp" | "lotus";
  photoUrl?: string;
  defaultLanguage: SupportedLocale;
  adminUserId: string;
  createdAt: string;
}
export interface CreateFamilyRequest {
  name: string;
  description?: string;
  symbol: FamilyContract["symbol"];
  defaultLanguage: SupportedLocale;
}

// 3. Family Members
export type ExtendedFamilyRole = "admin" | "adult" | "guardian" | "child" | "caregiver" | "trusted";
export interface FamilyMemberContract {
  id: string;
  familyId: string;
  userId?: string;
  name: string;
  relationship: string;
  role: ExtendedFamilyRole;
  preferredLanguage: SupportedLocale;
  photoUrl?: string;
  birthday?: string;
  importantDates?: Array<{ label: string; date: string }>;
  contactPreference?: "voice-note" | "phone-call" | "text" | "in-person";
  bio?: string;
  status: "active" | "invited" | "suspended";
  joinedAt: string;
}

// 4. Invitations
export type InvitationStatus = "pending" | "accepted" | "rejected" | "cancelled" | "expired" | "revoked";
export interface InvitationContract {
  id: string;
  familyId: string;
  recipientName: string;
  recipientEmail: string;
  relationship: string;
  role: ExtendedFamilyRole;
  status: InvitationStatus;
  inviteLink?: string;
  expiresAt: string;
  deliveryConfirmedByBackend: boolean;
  createdAt: string;
}
export interface CreateInvitationRequest {
  familyId: string;
  recipientName: string;
  recipientEmail: string;
  relationship: string;
  role: ExtendedFamilyRole;
  expiresInDays?: number;
}

// 5. Family Permissions
export interface FamilyPermissionsContract {
  memberId: string;
  canViewSharedMemories: boolean;
  canIncludeInBriefings: boolean;
  canReceiveSafetyAlerts: boolean;
  canManageCareEvents: boolean;
  canViewSharedDocuments: boolean;
}

// 6. Commitments
export interface CommitmentContract {
  id: string;
  familyId: string;
  title: string;
  requestedBy?: string;
  ownerMemberId?: string;
  ownerName: string;
  dueAt?: string;
  dueLabel: string;
  category: "promise" | "task" | "reminder" | "bill" | "travel" | "follow-up" | "medication";
  visibility: "family" | "private";
  status: "pending" | "completed" | "cancelled" | "rescheduled";
  source: "manual" | "voice-extracted" | "message-extracted";
  sourceLabel: string;
  createdAt: string;
  completedAt?: string;
}

// 7. Reminders
export interface ReminderContract {
  id: string;
  familyId: string;
  title: string;
  scheduleLabel: string;
  channel: "in-app" | "push" | "whatsapp-locked" | "voice-call-locked";
  category: "medication" | "appointment" | "birthday" | "bill" | "general";
  enabled: boolean;
  nextTriggerAt?: string;
}

// 8. Events
export interface FamilyEventContract {
  id: string;
  familyId: string;
  title: string;
  isoDate: string;
  dateLabel: string;
  category: "birthday" | "anniversary" | "appointment" | "gathering" | "reminder" | "celebration";
  visibility: "family" | "private";
  notes?: string;
}

// 9. Voice Sessions
export interface VoiceSessionContract {
  id: string;
  familyId?: string;
  locale: SupportedLocale;
  provider: "sarvam-realtime" | "browser-fallback";
  state: "idle" | "listening" | "processing" | "speaking" | "paused" | "interrupted" | "error" | "disconnected";
  startedAt: string;
  endedAt?: string;
}

// 10. Assistant Conversations
export interface AssistantContextPayload {
  familyId?: string;
  activeRoute: string;
  preferredLanguage: SupportedLocale;
  authorizedSummary?: string;
  memberNames?: string[];
  activeDocumentId?: string;
}
export interface AssistantMessageRequest {
  sessionId?: string;
  message: string;
  language: SupportedLocale;
  context: AssistantContextPayload;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
}
export interface AssistantMessageResponse {
  reply: string;
  language: SupportedLocale;
  source: "sarvam-105b" | "local-orchestrator" | "local-demo-assistant";
  model?: string;
  suggestedActions?: Array<{ label: string; route: string }>;
}

// 11. Transcriptions (Saaras boundary)
export interface TranscriptionRequest {
  audioMimeType: string;
  audioBase64: string;
  languageHint?: SupportedLocale;
  mode?: "transcribe" | "translate" | "codemix";
}
export interface TranscriptionResponse {
  transcript: string;
  detectedLanguage: SupportedLocale;
  provider: "saaras:v4" | "browser-speech-recognition";
}

// 12. Translations (Mayura boundary)
export interface TranslationRequest {
  text: string;
  sourceLanguage: SupportedLocale;
  targetLanguage: SupportedLocale;
}
export interface TranslationResponse {
  translatedText: string;
  provider: "mayura:v1" | "sarvam-translate:v1" | "local-unavailable";
}

// 13. Memories
export interface MemoryContract {
  id: string;
  familyId: string;
  title: string;
  category: "story" | "voice-note" | "photo" | "recipe" | "tradition" | "milestone";
  creatorName: string;
  originalLanguage: SupportedLocale;
  originalText: string;
  translatedText?: string;
  audioUrl?: string;
  imageUrl?: string;
  visibility: "family" | "private";
  favorite: boolean;
  tags: string[];
  year: number;
  createdAt: string;
}

// 14. StoryWorld Processing
export type StoryProcessingStepKey =
  | "audio_received"
  | "speech_transcription"
  | "language_translation"
  | "story_understanding"
  | "scene_generation"
  | "narration_generation"
  | "final_published";

export interface StoryProcessingStep {
  key: StoryProcessingStepKey;
  label: string;
  status: "pending" | "in_progress" | "completed" | "failed" | "awaiting_backend";
  updatedAt?: string;
}
export interface StoryWorldJobContract {
  storyId: string;
  consentVerified: boolean;
  steps: StoryProcessingStep[];
  overallStatus: "draft" | "processing" | "needs_review" | "published" | "failed";
}

// 15. Scam Analysis
export type ScamRiskCategory = "low_risk" | "needs_attention" | "high_risk" | "unable_to_determine";
export interface ScamAnalysisRequest {
  text?: string;
  url?: string;
  screenshotFileName?: string;
  language: SupportedLocale;
}
export interface ScamAnalysisResponse {
  riskCategory: ScamRiskCategory;
  indicators: string[];
  explanation: string;
  safeNextSteps: string[];
  analysisSource: "sarvam-105b" | "local-heuristic" | "illustrative-demo";
}

// 16. Document Uploads
export interface DocumentUploadRequest {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  category: "insurance" | "medical" | "prescription" | "bank" | "pension" | "utility" | "identity" | "notice" | "general";
  visibility: "private" | "family";
}
export interface DocumentUploadResponse {
  uploadId: string;
  signedUploadUrl?: string;
  status: "ready" | "uploading" | "processing" | "completed" | "failed";
}

// 17. Document Extraction
export interface DocumentExtractionContract {
  documentId: string;
  category: DocumentUploadRequest["category"];
  summary: string;
  summaryLanguage: SupportedLocale;
  detectedDates: string[];
  detectedAmounts: string[];
  importantClauses: string[];
  questionsForProfessional: string[];
  pageReferences: Array<{ page: number; excerpt: string }>;
  source: "sarvam-vision" | "local-extraction" | "illustrative-demo";
}

// 18. Notifications
export type NotificationCategory =
  | "family"
  | "commitments"
  | "reminders"
  | "story_processing"
  | "invitations"
  | "security"
  | "documents"
  | "account";
export interface NotificationContract {
  id: string;
  category: NotificationCategory;
  title: string;
  detail: string;
  href?: string;
  read: boolean;
  createdAt: string;
}

// 19. Privacy Preferences
export interface PrivacyPreferencesContract {
  profileVisibility: "family" | "private";
  allowAuthorizedSearch: boolean;
  allowPreCallContext: boolean;
  shareSafetyAlertsWithTrusted: boolean;
  approvedLocationReminders: boolean;
  dataExportStatus: "idle" | "queued" | "ready";
  accountDeletionStatus: "none" | "confirmation_required" | "requested";
}

// 20. Consent Records
export type ConsentPurposeKey =
  | "voice_processing"
  | "ai_assisted_features"
  | "family_info_sharing"
  | "notifications"
  | "whatsapp_notifications"
  | "voice_calling"
  | "voice_cloning";

export interface ConsentRecordContract {
  purpose: ConsentPurposeKey;
  granted: boolean;
  capabilityLocked: boolean;
  lockReason?: string;
  updatedAt?: string;
}

/**
 * Canonical FastAPI contract registry routed through the same-origin Next.js BFF proxy (`/api/v1/*`).
 * Keeps Supabase JWTs strictly in HttpOnly cookies while aligning 1:1 with FastAPI `/api/v1`.
 */
export const SETU_CONTRACT_REGISTRY: readonly ContractDescriptor[] = [
  { domain: "User Profile", method: "PATCH", path: "/api/v1/me/profile", auth: "required", permission: "owner:private", status: "ready-for-backend" },
  { domain: "Privacy Preferences", method: "GET", path: "/api/v1/me/privacy", auth: "required", permission: "owner:private", status: "ready-for-backend" },
  { domain: "Family", method: "POST", path: "/api/v1/families", auth: "required", permission: "auth:required", status: "ready-for-backend" },
  { domain: "Family Members", method: "GET", path: "/api/v1/families/:id/members", auth: "required", permission: "family:read", status: "ready-for-backend" },
  { domain: "Invitations", method: "POST", path: "/api/v1/families/:id/invitations", auth: "required", permission: "family:admin", status: "ready-for-backend" },
  { domain: "Invitation Accept", method: "POST", path: "/api/v1/invitations/accept", auth: "required", permission: "auth:required", status: "ready-for-backend" },
  { domain: "Family Permissions", method: "PATCH", path: "/api/v1/families/:id/members/:memberId/permissions", auth: "required", permission: "family:admin", status: "ready-for-backend" },
  { domain: "Family Messages", method: "POST", path: "/api/v1/families/:id/messages", auth: "required", permission: "family:member", status: "ready-for-backend" },
  { domain: "Commitments", method: "POST", path: "/api/v1/families/:id/commitments", auth: "required", permission: "family:member", status: "ready-for-backend" },
  { domain: "Reminders", method: "GET", path: "/api/v1/families/:id/reminders", auth: "required", permission: "family:member", status: "ready-for-backend" },
  { domain: "Events", method: "GET", path: "/api/v1/families/:id/events", auth: "required", permission: "family:read", status: "ready-for-backend" },
  { domain: "Voice Sessions", method: "POST", path: "/api/v1/voice/sessions", auth: "required", permission: "auth:required", status: "server-proxy-ready" },
  { domain: "Assistant Conversations", method: "POST", path: "/api/v1/assistant/chat", auth: "required", permission: "family:read", status: "server-proxy-ready" },
  { domain: "Assistant TTS (Bulbul)", method: "POST", path: "/api/v1/assistant/tts", auth: "required", permission: "auth:required", status: "server-proxy-ready" },
  { domain: "Transcriptions (Saaras)", method: "POST", path: "/api/v1/assistant/stt", auth: "required", permission: "auth:required", status: "ready-for-backend" },
  { domain: "Translations (Mayura)", method: "POST", path: "/api/v1/assistant/translate", auth: "required", permission: "auth:required", status: "ready-for-backend" },
  { domain: "Memories", method: "GET", path: "/api/v1/families/:id/memories", auth: "required", permission: "family:read", status: "ready-for-backend" },
  { domain: "StoryWorld Processing", method: "GET", path: "/api/v1/stories/:id/jobs", auth: "required", permission: "family:read", status: "ready-for-backend" },
  { domain: "Scam Analysis", method: "POST", path: "/api/v1/safety/analyze", auth: "required", permission: "auth:required", status: "ready-for-backend" },
  { domain: "Document Uploads", method: "POST", path: "/api/v1/documents/uploads", auth: "required", permission: "owner:private", status: "ready-for-backend" },
  { domain: "Document Extraction", method: "GET", path: "/api/v1/documents/:id/extraction", auth: "required", permission: "owner:private", status: "ready-for-backend" },
  { domain: "Notifications", method: "GET", path: "/api/v1/notifications", auth: "required", permission: "owner:private", status: "ready-for-backend" },
  { domain: "Notifications Read All", method: "PATCH", path: "/api/v1/notifications/read-all", auth: "required", permission: "owner:private", status: "ready-for-backend" },
  { domain: "Consent Records", method: "PATCH", path: "/api/v1/me/consents/:purpose", auth: "required", permission: "owner:private", status: "capability-locked" },
] as const;
