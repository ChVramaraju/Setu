import type { SupportedLocale } from "@setu/shared-types";

export type FamilyRole = "admin" | "adult" | "guardian" | "child" | "caregiver" | "trusted";

export type RelationshipType =
  | "Grandfather"
  | "Grandmother"
  | "Father"
  | "Mother"
  | "Son"
  | "Daughter"
  | "Brother"
  | "Sister"
  | "Spouse"
  | "Grandchild"
  | "Relative"
  | "Custom";

export interface FamilySpace {
  id: string;
  name: string;
  description?: string;
  defaultLanguage?: SupportedLocale;
  symbol: "bridge" | "tree" | "lamp" | "lotus";
  photoUrl?: string;
  createdAt: string;
  isSamplePreview?: boolean;
}

export interface FamilyMember {
  id: string;
  familyId: string;
  userId?: string;
  name: string;
  relationship: RelationshipType;
  customRelationship?: string;
  role: FamilyRole;
  preferredLanguage: SupportedLocale;
  birthday?: string;
  importantDates?: Array<{ label: string; date: string }>;
  contactPreference?: "voice-note" | "phone-call" | "text" | "in-person";
  photoUrl?: string;
  bio?: string;
  status: "active" | "invited";
  shareMemories: boolean;
  shareBriefings: boolean;
  shareSafetyAlerts: boolean;
  isCurrentUser?: boolean;
  joinedAt: string;
}

export interface FamilyInvitation {
  id: string;
  familyId: string;
  token: string;
  recipientEmail: string;
  recipientName: string;
  relationship: RelationshipType;
  role: FamilyRole;
  status: "pending" | "accepted" | "rejected" | "cancelled" | "revoked" | "expired";
  emailSent?: boolean;
  emailDeliveryStatus?: string;
  createdAt: string;
  expiresAt: string;
}

export interface ReceivedInvitation {
  id: string;
  familyId: string;
  familyName: string;
  familySymbol: FamilySpace["symbol"];
  inviterName: string;
  recipientName: string;
  recipientEmail: string;
  relationship: RelationshipType;
  role: FamilyRole;
  status: "pending";
  createdAt: string;
  expiresAt: string;
}

export interface FamilyMessage {
  id: string;
  familyId: string;
  senderId: string;
  senderName: string;
  kind: "text" | "voice" | "announcement";
  originalLanguage: SupportedLocale;
  content: string;
  translatedContent?: string;
  audioDataUrl?: string;
  heard: boolean;
  createdAt: string;
}

export interface CommitmentItem {
  id: string;
  familyId: string;
  title: string;
  requestedBy?: string;
  ownerName: string;
  dueLabel: string;
  category: "promise" | "task" | "reminder" | "bill" | "travel" | "follow-up" | "medication";
  visibility: "family" | "private";
  status: "pending" | "completed" | "cancelled" | "rescheduled";
  sourceLabel: string;
  createdAt: string;
  completedAt?: string;
}

export interface FamilyEvent {
  id: string;
  familyId: string;
  title: string;
  dateLabel: string;
  isoDate: string;
  category: "birthday" | "anniversary" | "appointment" | "gathering" | "reminder";
  visibility: "family" | "private";
  notes?: string;
  createdAt: string;
}

export type MemoryCategory = "story" | "voice-note" | "photo" | "recipe" | "tradition" | "milestone";

export interface MemoryEntry {
  id: string;
  familyId: string;
  title: string;
  category: MemoryCategory;
  creatorName: string;
  originalLanguage: SupportedLocale;
  originalText: string;
  translatedText?: string;
  audioDataUrl?: string;
  hasAudio?: boolean;
  audioAssetId?: string;
  audioMimeType?: string;
  imageUrl?: string;
  visibility: "family" | "private";
  favorite?: boolean;
  tags: string[];
  createdAt: string;
}

export interface StoryScene {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  narrationAudioKey?: string;
  aiLabelled: boolean;
}

export interface StoryProcessingStage {
  key:
    | "audio_received"
    | "speech_transcription"
    | "language_translation"
    | "story_understanding"
    | "scene_generation"
    | "narration_generation"
    | "final_published";
  label: string;
  status: "pending" | "in_progress" | "completed" | "failed" | "awaiting_backend";
  provider?: string;
  errorCode?: string | null;
  updatedAt?: string;
}

export interface StoryProject {
  id: string;
  familyId: string;
  title: string;
  narratorName: string;
  originalLanguage: SupportedLocale;
  originalAudioUrl?: string;
  originalTranscript: string;
  englishTranslation: string;
  summary: string;
  scenes: StoryScene[];
  processingStages?: StoryProcessingStage[];
  consentRecorded: boolean;
  storyboardApproved: boolean;
  visibility: "family" | "private";
  createdAt: string;
}

export interface ScamCheckRecord {
  id: string;
  submittedText: string;
  submittedUrl?: string;
  sender?: string;
  channel?: "sms" | "phone" | "email" | "web" | "unknown";
  imagePreviewName?: string;
  riskLevel: "low" | "caution" | "high" | "unknown";
  confidence?: number;
  indicators: string[];
  explanation: string;
  safeNextSteps: string[];
  analysisSource: "sarvam-105b" | "local-heuristic";
  sharedWithMemberName?: string;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  category: "medical" | "prescription" | "insurance" | "bank" | "pension" | "utility" | "identity" | "notice" | "general";
  extractedText: string;
  detectedDates: string[];
  detectedAmounts: string[];
  importantClauses?: string[];
  summaryLanguage?: SupportedLocale;
  pageReferences?: Array<{ page: number; chars?: number; method?: string; excerpt?: string }>;
  plainSummary: string;
  questionsForPro: string[];
  visibility: "private" | "family";
  storageUploaded?: boolean;
  storageError?: string | null;
  ocrJobId?: string | null;
  sourceLabel:
    | "sarvam-105b"
    | "sarvam-vision"
    | "sarvam-vision+sarvam-105b"
    | "local-extraction"
    | "local-pdf-text"
    | "windows-local-ocr"
    | "ocr-required";
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  category?:
    | "family"
    | "commitments"
    | "reminders"
    | "story_processing"
    | "invitations"
    | "security"
    | "documents"
    | "account";
  title: string;
  detail: string;
  href?: string;
  read: boolean;
  createdAt: string;
}

export interface ConversationMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  language: SupportedLocale;
  source?: "sarvam-105b" | "local-orchestrator";
  timestamp: string;
}

export interface EmergencyContactEntry {
  id: string;
  name: string;
  relation: string;
  phone: string;
}

export interface CareNoteEntry {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface ConsentPreferences {
  voice_processing: boolean;
  ai_assisted_features: boolean;
  family_info_sharing: boolean;
  notifications: boolean;
  whatsapp_notifications: false; // Capability-locked until provider backend active
  voice_calling: false; // Capability-locked until provider backend active
  voice_cloning?: false; // Capability-locked off by default
}

export interface PortalUserSettings {
  displayName: string;
  photoUrl?: string;
  preferredLanguage: SupportedLocale;
  timeZone?: string;
  theme?: "dark" | "light" | "system";
  speakResponses: boolean;
  largeTextMode: boolean;
  simplifiedElderMode: boolean;
  reducedMotionPref?: boolean;
  highContrastMode?: boolean;
  notificationsEnabled: boolean;
  recordingConsentDefault: boolean;
  approvedLocationSharing?: boolean;
  consents?: ConsentPreferences;
  emergencyContacts?: EmergencyContactEntry[];
  voiceCloningEnabled: false; // Explicitly locked OFF by default per safety policy
}

export interface PortalSnapshot {
  family: FamilySpace | null;
  members: FamilyMember[];
  invitations: FamilyInvitation[];
  receivedInvitations?: ReceivedInvitation[];
  messages: FamilyMessage[];
  commitments: CommitmentItem[];
  events: FamilyEvent[];
  memories: MemoryEntry[];
  stories: StoryProject[];
  scamChecks: ScamCheckRecord[];
  documents: DocumentRecord[];
  careNotes?: CareNoteEntry[];
  notifications: NotificationItem[];
  conversation: ConversationMessage[];
  settings: PortalUserSettings;
}

export interface BriefingItem {
  id: string;
  kind: "commitment" | "voice" | "event" | "memory" | "story" | "starter";
  title: string;
  detail: string;
  source: string;
  timestamp?: string;
  href?: string;
  commitmentId?: string;
}
