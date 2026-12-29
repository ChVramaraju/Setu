import type { SupportedLocale } from "@setu/shared-types";
import type {
  CommitmentItem,
  ConsentPreferences,
  DocumentRecord,
  EmergencyContactEntry,
  FamilyEvent,
  FamilyInvitation,
  FamilyMember,
  FamilyMessage,
  FamilyRole,
  FamilySpace,
  MemoryCategory,
  MemoryEntry,
  NotificationItem,
  PortalSnapshot,
  ReceivedInvitation,
  RelationshipType,
  ScamCheckRecord,
  StoryProject,
} from "@/lib/portal/types";
import { setuApiRequest } from "./api-client";

/**
 * Real BFF-backed data loader & snake_case -> camelCase mappers for `/app/*`.
 * Strictly unused in `/demo` mode so demo data stays 100% isolated.
 */

type Row = Record<string, unknown>;

const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : fallback;
const optStr = (v: unknown): string | undefined =>
  typeof v === "string" && v.length > 0 ? v : undefined;
const bool = (v: unknown, fallback = false): boolean =>
  typeof v === "boolean" ? v : fallback;
const num = (v: unknown, fallback = 0): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const arrStr = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

const RISK_MAP: Record<string, ScamCheckRecord["riskLevel"]> = {
  low_risk: "low",
  needs_attention: "caution",
  high_risk: "high",
  unable_to_determine: "unknown",
};

function mapFamily(row: Row): FamilySpace {
  const sym = str(row.symbol, "bridge");
  return {
    id: str(row.id),
    name: str(row.name, "My Family"),
    symbol: (["bridge", "tree", "lamp", "lotus"].includes(sym)
      ? sym
      : "bridge") as FamilySpace["symbol"],
    createdAt: str(row.created_at, new Date().toISOString()),
    isSamplePreview: false,
  };
}

function mapMember(row: Row, currentUserId?: string): FamilyMember {
  const roleRaw = str(row.role, "adult");
  const role: FamilyRole =
    roleRaw === "admin" || roleRaw === "guardian" || roleRaw === "child"
      ? roleRaw
      : "adult";
  const statusRaw = str(row.status, "active");
  const status: FamilyMember["status"] = statusRaw === "invited" ? "invited" : "active";
  return {
    id: str(row.id),
    familyId: str(row.family_id),
    userId: optStr(row.user_id),
    name: str(row.display_name, "Member"),
    relationship: str(row.relationship_label, "Custom") as RelationshipType,
    role,
    preferredLanguage: str(row.preferred_language, "en-IN") as SupportedLocale,
    contactPreference:
      (optStr(row.contact_preference) as FamilyMember["contactPreference"]) ?? undefined,
    status,
    shareMemories: bool(row.can_view_shared_memories, true),
    shareBriefings: bool(row.can_include_in_briefings, true),
    shareSafetyAlerts: bool(row.can_receive_safety_alerts, false),
    isCurrentUser: Boolean(currentUserId && str(row.user_id) === currentUserId),
    joinedAt: str(row.joined_at, new Date().toISOString()),
  };
}

function mapInvitation(row: Row): FamilyInvitation {
  const statusRaw = str(row.status, "pending");
  const status: FamilyInvitation["status"] =
    statusRaw === "accepted" ||
    statusRaw === "rejected" ||
    statusRaw === "cancelled" ||
    statusRaw === "expired" ||
    statusRaw === "revoked"
      ? statusRaw === "cancelled"
        ? "revoked"
        : statusRaw
      : "pending";
  const roleRaw = str(row.role, "adult");
  const role: FamilyRole =
    roleRaw === "admin" || roleRaw === "guardian" || roleRaw === "child" ? roleRaw : "adult";
  return {
    id: str(row.id),
    familyId: str(row.family_id),
    token: optStr(row.inviteToken) ?? str(row.id),
    recipientName: str(row.recipient_name),
    recipientEmail: str(row.recipient_email),
    relationship: str(row.relationship_label, "Custom") as RelationshipType,
    role,
    status,
    emailSent: typeof row.emailSent === "boolean" ? row.emailSent : false,
    emailDeliveryStatus: optStr(row.emailDeliveryStatus) ?? "email_provider_not_configured",
    createdAt: str(row.created_at, new Date().toISOString()),
    expiresAt: str(row.expires_at, new Date().toISOString()),
  };
}

export function mapReceivedInvitation(row: Row): ReceivedInvitation {
  const sym = str(row.family_symbol, "bridge");
  const roleRaw = str(row.role, "adult");
  const role: FamilyRole =
    roleRaw === "admin" ||
    roleRaw === "guardian" ||
    roleRaw === "caregiver" ||
    roleRaw === "trusted" ||
    roleRaw === "child"
      ? roleRaw
      : "adult";
  return {
    id: str(row.id),
    familyId: str(row.family_id),
    familyName: str(row.family_name, "Family Circle"),
    familySymbol: (["bridge", "tree", "lamp", "lotus"].includes(sym)
      ? sym
      : "bridge") as FamilySpace["symbol"],
    inviterName: str(row.inviter_name, "Family Admin"),
    recipientName: str(row.recipient_name),
    recipientEmail: str(row.recipient_email),
    relationship: str(row.relationship_label, "Custom") as RelationshipType,
    role,
    status: "pending",
    createdAt: str(row.created_at, new Date().toISOString()),
    expiresAt: str(row.expires_at, new Date().toISOString()),
  };
}

function mapCommitment(row: Row): CommitmentItem {
  const statusRaw = str(row.status, "pending");
  const status: CommitmentItem["status"] =
    statusRaw === "completed" || statusRaw === "cancelled" || statusRaw === "rescheduled"
      ? statusRaw
      : "pending";
  return {
    id: str(row.id),
    familyId: str(row.family_id),
    title: str(row.title),
    requestedBy: optStr(row.requested_by),
    ownerName: optStr(row.requested_by) ?? "You",
    dueLabel: str(row.due_label, "Upcoming"),
    category: str(row.category, "promise") as CommitmentItem["category"],
    visibility: str(row.visibility, "family") === "private" ? "private" : "family",
    status,
    sourceLabel: str(row.source_label, "Synced"),
    createdAt: str(row.created_at, new Date().toISOString()),
    completedAt: optStr(row.completed_at),
  };
}

function mapEvent(row: Row): FamilyEvent {
  const catRaw = str(row.category, "gathering");
  const category: FamilyEvent["category"] =
    catRaw === "birthday" ||
    catRaw === "anniversary" ||
    catRaw === "appointment" ||
    catRaw === "gathering" ||
    catRaw === "reminder"
      ? catRaw
      : "gathering";
  return {
    id: str(row.id),
    familyId: str(row.family_id),
    title: str(row.title),
    isoDate: str(row.event_date),
    dateLabel: str(row.date_label, "Upcoming"),
    category,
    visibility: str(row.visibility, "family") === "private" ? "private" : "family",
    notes: optStr(row.notes),
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

function mapMessage(row: Row, userNames: Map<string, string>): FamilyMessage {
  const kindRaw = str(row.kind, "text");
  const senderId = optStr(row.sender_user_id) ?? "member";
  const resolvedName =
    str(row.sender_role) === "assistant"
      ? "Setu"
      : userNames.get(senderId) ?? "Family Member";
  return {
    id: str(row.id),
    familyId: str(row.family_id),
    senderId,
    senderName: resolvedName,
    kind: kindRaw === "voice" || kindRaw === "announcement" ? kindRaw : "text",
    originalLanguage: str(row.original_language, "en-IN") as SupportedLocale,
    content: str(row.original_content),
    translatedContent: optStr(row.translated_content),
    createdAt: str(row.created_at, new Date().toISOString()),
    heard: true,
  };
}

function mapMemory(row: Row): MemoryEntry {
  return {
    id: str(row.id),
    familyId: str(row.family_id),
    title: str(row.title),
    category: str(row.category, "story") as MemoryCategory,
    creatorName: str(row.creator_name, "Family"),
    originalLanguage: str(row.original_language, "en-IN") as SupportedLocale,
    originalText: str(row.original_text),
    translatedText: optStr(row.translated_text),
    hasAudio: bool(row.has_audio, false),
    audioAssetId: optStr(row.audio_asset_id),
    audioMimeType: optStr(row.audio_mime_type),
    visibility: str(row.visibility, "family") === "private" ? "private" : "family",
    favorite: bool(row.favorite, false),
    tags: arrStr(row.tags),
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

export const STORY_STEP_LABELS: Record<string, string> = {
  audio_received: "Audio received",
  speech_transcription: "Speech transcription (Saaras)",
  language_translation: "Language translation (Mayura)",
  story_understanding: "Story understanding (Sarvam 105B)",
  scene_generation: "Scene generation (motion-illustrated)",
  narration_generation: "Narration generation (Bulbul)",
  final_published: "Final story published",
};

const ALLOWED_STORY_STEP_KEYS = new Set([
  "audio_received",
  "speech_transcription",
  "language_translation",
  "story_understanding",
  "scene_generation",
  "narration_generation",
  "final_published",
]);

const ALLOWED_STORY_STEP_STATUS = new Set([
  "pending",
  "in_progress",
  "completed",
  "failed",
  "awaiting_backend",
]);

export function mapStoryScenes(rawScenes: unknown): StoryProject["scenes"] {
  if (!Array.isArray(rawScenes)) return [];
  return (rawScenes as Row[]).map((sc, idx) => ({
    id: str(sc.id, `sc_${idx + 1}`),
    title: str(sc.title, `Scene ${idx + 1}`),
    caption: str(sc.caption),
    imageUrl: str(sc.image_storage_key, "/images/landing/storyworld-grandmother.jpg"),
    narrationAudioKey: optStr(sc.narration_audio_key),
    aiLabelled: bool(sc.ai_labelled, true),
  }));
}

export function mapStoryStep(
  rawStep: unknown,
): NonNullable<StoryProject["processingStages"]>[number] | null {
  if (!rawStep || typeof rawStep !== "object") return null;
  const st = rawStep as Row;
  const rawKey = str(st.step_key);
  if (!ALLOWED_STORY_STEP_KEYS.has(rawKey)) return null;
  const rawStat = str(st.status, "pending");
  return {
    key: rawKey as NonNullable<StoryProject["processingStages"]>[number]["key"],
    label: STORY_STEP_LABELS[rawKey] ?? rawKey.replace(/_/g, " "),
    status: (ALLOWED_STORY_STEP_STATUS.has(rawStat)
      ? rawStat
      : "awaiting_backend") as NonNullable<StoryProject["processingStages"]>[number]["status"],
    provider: optStr(st.provider),
    errorCode: st.error_code === null ? null : optStr(st.error_code),
    updatedAt: optStr(st.updated_at),
  };
}

export function mapStorySteps(rawSteps: unknown): NonNullable<StoryProject["processingStages"]> {
  if (!Array.isArray(rawSteps)) return [];
  return rawSteps
    .map(mapStoryStep)
    .filter((s): s is NonNullable<StoryProject["processingStages"]>[number] => s !== null);
}

export function mapStory(row: Row): StoryProject {
  const stageRaw = str(row.overall_status, "draft");
  const transcript = str(row.original_transcript);
  const translation = str(row.english_translation);
  const scenes = mapStoryScenes(row.scenes);
  const mappedSteps = mapStorySteps(row.steps);

  const processingStages: StoryProject["processingStages"] =
    mappedSteps.length > 0
      ? mappedSteps
      : [
          { key: "audio_received", label: STORY_STEP_LABELS.audio_received, status: "pending" },
          {
            key: "speech_transcription",
            label: STORY_STEP_LABELS.speech_transcription,
            status: transcript ? "completed" : "pending",
          },
          {
            key: "language_translation",
            label: STORY_STEP_LABELS.language_translation,
            status: translation && translation !== transcript ? "completed" : "awaiting_backend",
          },
          {
            key: "story_understanding",
            label: STORY_STEP_LABELS.story_understanding,
            status: "awaiting_backend",
          },
          {
            key: "scene_generation",
            label: STORY_STEP_LABELS.scene_generation,
            status: scenes.length > 0 ? "completed" : "pending",
          },
          {
            key: "narration_generation",
            label: STORY_STEP_LABELS.narration_generation,
            status: "awaiting_backend",
          },
          {
            key: "final_published",
            label: STORY_STEP_LABELS.final_published,
            status: stageRaw === "published" ? "completed" : "awaiting_backend",
          },
        ];

  return {
    id: str(row.id),
    familyId: str(row.family_id),
    title: str(row.title),
    narratorName: str(row.narrator_name),
    originalLanguage: str(row.original_language, "en-IN") as SupportedLocale,
    originalTranscript: transcript,
    englishTranslation: translation,
    summary: (translation || transcript).slice(0, 140),
    consentRecorded: bool(row.consent_recorded, true),
    storyboardApproved: bool(row.storyboard_approved, false),
    scenes,
    processingStages,
    visibility: str(row.visibility, "family") === "private" ? "private" : "family",
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

function mapSafetyCheck(row: Row): ScamCheckRecord {
  const srcRaw = str(row.analysis_source, "local-heuristic");
  return {
    id: str(row.id),
    submittedText: "Stored minimized safety check",
    riskLevel: RISK_MAP[str(row.risk_category)] ?? "unknown",
    indicators: arrStr(row.indicators),
    explanation: str(row.explanation),
    safeNextSteps: arrStr(row.safe_next_steps),
    analysisSource: srcRaw === "sarvam-105b" ? "sarvam-105b" : "local-heuristic",
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

function mapDocument(row: Row): DocumentRecord {
  const ext = (row.extraction && typeof row.extraction === "object"
    ? (row.extraction as Row)
    : null);
  const jobProv = optStr(row.extraction_provider);
  const srcRaw = jobProv ?? (ext ? str(ext.source, "local-extraction") : "local-extraction");
  const sourceLabel: DocumentRecord["sourceLabel"] =
    srcRaw === "sarvam-105b" ||
    srcRaw === "sarvam-vision" ||
    srcRaw === "sarvam-vision+sarvam-105b" ||
    srcRaw === "local-pdf-text" ||
    srcRaw === "windows-local-ocr" ||
    srcRaw === "ocr-required"
      ? srcRaw
      : "local-extraction";
  const rawRefs = ext && Array.isArray(ext.page_references) ? (ext.page_references as Row[]) : [];
  const pageReferences = rawRefs
    .filter((r) => r && typeof r === "object")
    .map((r) => ({
      page: num(r.page, 1),
      chars: typeof r.chars === "number" ? r.chars : undefined,
      method: optStr(r.method),
      excerpt: optStr(r.excerpt),
    }));
  return {
    id: str(row.id),
    fileName: str(row.file_name),
    fileType: str(row.mime_type, "application/pdf"),
    fileSizeBytes: num(row.size_bytes, 0),
    category: str(row.category, "general") as DocumentRecord["category"],
    visibility: str(row.visibility, "private") === "family" ? "family" : "private",
    extractedText: "",
    plainSummary: ext
      ? str(ext.summary, "Extraction summary stored privately.")
      : "Uploaded metadata stored privately. Extract text to review a summary.",
    summaryLanguage: ext ? (optStr(ext.summary_language) as SupportedLocale | undefined) : undefined,
    detectedDates: ext ? arrStr(ext.detected_dates) : [],
    detectedAmounts: ext ? arrStr(ext.detected_amounts) : [],
    importantClauses: ext ? arrStr(ext.important_clauses) : [],
    questionsForPro: ext ? arrStr(ext.questions_for_professional) : [],
    pageReferences,
    sourceLabel,
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

function mapNotification(row: Row): NotificationItem {
  return {
    id: str(row.id),
    title: str(row.title),
    detail: str(row.detail),
    read: Boolean(row.read_at),
    createdAt: str(row.created_at, new Date().toISOString()),
    href: optStr(row.href),
  };
}

function mapContact(row: Row): EmergencyContactEntry {
  return {
    id: str(row.id),
    name: str(row.contact_name),
    relation: str(row.relation_label),
    phone: str(row.phone_number),
  };
}

export interface HydrationResult {
  ok: boolean;
  snapshot: Partial<PortalSnapshot> | null;
  error: string | null;
  statusCode: number;
}

/**
 * Fetches the authenticated user's real PostgreSQL state through the
 * same-origin `/api/v1/[...path]` BFF proxy.
 */
export async function fetchProductionPortalSnapshot(
  currentUserId?: string,
): Promise<HydrationResult> {
  // Probe the critical protected endpoint first so expired/revoked sessions fail cleanly
  // with 1 request instead of bursting 8 parallel 401s, and so the BFF can coalesce any
  // token refresh or clock-skew readiness wait before fanning out.
  const familiesRes = await setuApiRequest<{ items?: Row[] }>("/api/v1/families");
  if (!familiesRes.ok) {
    return {
      ok: false,
      snapshot: null,
      error: familiesRes.error?.message || "Setu backend API is unreachable.",
      statusCode: familiesRes.error?.status ?? 0,
    };
  }

  const [
    profileRes,
    consentsRes,
    safetyRes,
    docsRes,
    notifsRes,
    contactsRes,
    privacyRes,
    myInvitesRes,
  ] = await Promise.all([
    setuApiRequest<Row>("/api/v1/me/profile"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/me/consents"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/safety/history"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/documents"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/notifications"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/me/trusted-contacts"),
    setuApiRequest<Row>("/api/v1/me/privacy"),
    remoteListMyInvitations(),
  ]);

  const families = (familiesRes.data?.items ?? []).map(mapFamily);
  const activeFamily = families[0] ?? null;

  const consents: ConsentPreferences = {
    voice_processing: false,
    ai_assisted_features: false,
    family_info_sharing: false,
    notifications: true,
    whatsapp_notifications: false,
    voice_calling: false,
    voice_cloning: false,
  };
  for (const row of consentsRes.data?.items ?? []) {
    const purpose = str(row.purpose);
    if (
      purpose === "voice_processing" ||
      purpose === "ai_assisted_features" ||
      purpose === "family_info_sharing" ||
      purpose === "notifications"
    ) {
      consents[purpose] = bool(row.granted, false);
    }
  }

  const profile = profileRes.ok ? profileRes.data : null;
  const privacy = privacyRes.ok ? privacyRes.data : null;

  const baseSnapshot: Partial<PortalSnapshot> = {
    family: activeFamily,
    members: [],
    invitations: [],
    receivedInvitations: myInvitesRes.ok
      ? (myInvitesRes.data?.items ?? []).map(mapReceivedInvitation)
      : [],
    messages: [],
    commitments: [],
    events: [],
    memories: [],
    stories: [],
    scamChecks: (safetyRes.data?.items ?? []).map(mapSafetyCheck),
    documents: (docsRes.data?.items ?? []).map(mapDocument),
    notifications: (notifsRes.data?.items ?? []).map(mapNotification),
    settings: {
      displayName: profile ? str(profile.display_name) : "",
      preferredLanguage: (profile
        ? str(profile.preferred_language, "en-IN")
        : "en-IN") as SupportedLocale,
      timeZone: profile ? str(profile.time_zone, "Asia/Kolkata") : "Asia/Kolkata",
      theme: (profile ? str(profile.theme, "dark") : "dark") as "dark" | "light" | "system",
      speakResponses: true,
      largeTextMode: profile ? bool(profile.large_text, false) : false,
      simplifiedElderMode: profile ? bool(profile.simplified_mode, false) : false,
      reducedMotionPref: profile ? bool(profile.reduced_motion, false) : false,
      highContrastMode: profile ? bool(profile.high_contrast, false) : false,
      notificationsEnabled: consents.notifications,
      recordingConsentDefault: consents.voice_processing,
      approvedLocationSharing: privacy ? bool(privacy.approved_location_reminders, false) : false,
      consents,
      emergencyContacts: (contactsRes.data?.items ?? []).map(mapContact),
      voiceCloningEnabled: false,
    },
  };

  if (!activeFamily) {
    return { ok: true, snapshot: baseSnapshot, error: null, statusCode: 200 };
  }

  const fid = activeFamily.id;
  const [
    membersRes,
    invitesRes,
    commitmentsRes,
    eventsRes,
    messagesRes,
    memoriesRes,
    storiesRes,
  ] = await Promise.all([
    setuApiRequest<{ items?: Row[] }>(`/api/v1/families/${fid}/members`),
    setuApiRequest<{ items?: Row[] }>(`/api/v1/families/${fid}/invitations`),
    setuApiRequest<{ items?: Row[] }>(`/api/v1/families/${fid}/commitments`),
    setuApiRequest<{ items?: Row[] }>(`/api/v1/families/${fid}/events`),
    setuApiRequest<{ items?: Row[] }>(`/api/v1/families/${fid}/messages`),
    setuApiRequest<{ items?: Row[] }>(`/api/v1/families/${fid}/memories`),
    setuApiRequest<{ items?: Row[] }>(`/api/v1/families/${fid}/stories`),
  ]);

  const activeMembersRaw = (membersRes.data?.items ?? []).filter(
    (r) => str(r.status, "active") !== "revoked",
  );
  const userNames = new Map<string, string>();
  for (const r of activeMembersRaw) {
    const uid = optStr(r.user_id);
    const name = optStr(r.display_name);
    if (uid && name) userNames.set(uid, name);
  }
  baseSnapshot.members = activeMembersRaw.map((r) => mapMember(r, currentUserId));
  baseSnapshot.invitations = (invitesRes.data?.items ?? []).map(mapInvitation);
  baseSnapshot.commitments = (commitmentsRes.data?.items ?? []).map(mapCommitment);
  baseSnapshot.events = (eventsRes.data?.items ?? []).map(mapEvent);
  baseSnapshot.messages = (messagesRes.data?.items ?? []).map((r) => mapMessage(r, userNames));
  baseSnapshot.memories = (memoriesRes.data?.items ?? []).map(mapMemory);
  baseSnapshot.stories = (storiesRes.data?.items ?? []).map(mapStory);

  return { ok: true, snapshot: baseSnapshot, error: null, statusCode: 200 };
}

export async function remoteCreateFamily(payload: {
  name: string;
  symbol: FamilySpace["symbol"];
  description?: string;
  defaultLanguage?: SupportedLocale;
}) {
  return setuApiRequest<Row>("/api/v1/families", {
    method: "POST",
    body: {
      name: payload.name,
      symbol: payload.symbol,
      description: payload.description,
      defaultLanguage: payload.defaultLanguage ?? "en-IN",
    },
  });
}

export async function remoteCreateInvitation(
  familyId: string,
  payload: {
    recipientName: string;
    recipientEmail: string;
    relationship: string;
    role: FamilyRole;
    expiresInDays?: number;
  },
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/invitations`, {
    method: "POST",
    body: payload,
  });
}

export async function remoteResendInvitation(familyId: string, invitationId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/invitations/${invitationId}/resend`, {
    method: "POST",
  });
}

export async function remoteListMyInvitations() {
  return setuApiRequest<{ items?: Row[] }>("/api/v1/me/invitations");
}

export async function remoteAcceptMyInvitation(invitationId: string) {
  return setuApiRequest<Row>(`/api/v1/me/invitations/${invitationId}/accept`, {
    method: "POST",
  });
}

export async function remoteDeclineMyInvitation(invitationId: string) {
  return setuApiRequest<Row>(`/api/v1/me/invitations/${invitationId}/decline`, {
    method: "POST",
  });
}

export async function remoteAcceptInvitationByToken(token: string) {
  return setuApiRequest<Row>("/api/v1/invitations/accept", {
    method: "POST",
    body: { token },
  });
}

export async function remoteRevokeInvitation(familyId: string, invitationId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/invitations/${invitationId}`, {
    method: "PATCH",
    body: { status: "revoked" },
  });
}

export async function remoteCreateMessage(
  familyId: string,
  payload: {
    kind: FamilyMessage["kind"];
    originalLanguage: SupportedLocale;
    originalContent: string;
    translatedContent?: string;
  },
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/messages`, {
    method: "POST",
    body: payload,
  });
}

export async function remoteCreateCommitment(
  familyId: string,
  payload: {
    title: string;
    requestedBy?: string;
    dueLabel: string;
    category: CommitmentItem["category"];
    visibility: "family" | "private";
  },
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/commitments`, {
    method: "POST",
    body: payload,
  });
}

export async function remoteUpdateCommitmentStatus(
  familyId: string,
  commitmentId: string,
  status: CommitmentItem["status"],
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/commitments/${commitmentId}/status`, {
    method: "PATCH",
    body: { status },
  });
}

export async function remoteDeleteCommitment(familyId: string, commitmentId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/commitments/${commitmentId}`, {
    method: "DELETE",
  });
}

export async function remoteCreateEvent(
  familyId: string,
  payload: {
    title: string;
    eventDate: string;
    dateLabel: string;
    category: FamilyEvent["category"];
    visibility: "family" | "private";
    notes?: string;
  },
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/events`, {
    method: "POST",
    body: payload,
  });
}

export async function remoteDeleteEvent(familyId: string, eventId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/events/${eventId}`, {
    method: "DELETE",
  });
}

export async function remoteCreateMemory(
  familyId: string,
  payload: {
    title: string;
    category: MemoryCategory;
    creatorName: string;
    originalLanguage: SupportedLocale;
    originalText: string;
    translatedText?: string;
    visibility: "family" | "private";
    tags: string[];
  },
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/memories`, {
    method: "POST",
    body: payload,
  });
}

export async function remoteToggleMemoryFavorite(
  familyId: string,
  memoryId: string,
  favorite: boolean,
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/memories/${memoryId}`, {
    method: "PATCH",
    body: { favorite },
  });
}

export async function remoteDeleteMemory(familyId: string, memoryId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/memories/${memoryId}`, {
    method: "DELETE",
  });
}

export async function remoteCreateStory(
  familyId: string,
  payload: {
    title: string;
    narratorName: string;
    originalLanguage: SupportedLocale;
    originalTranscript: string;
    englishTranslation?: string;
    visibility: "family" | "private";
  },
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/stories`, {
    method: "POST",
    body: { ...payload, consentRecorded: true },
  });
}

export async function remoteApproveStoryboard(familyId: string, storyId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/stories/${storyId}`, {
    method: "PATCH",
    body: { storyboardApproved: true },
  });
}

export async function remoteDeleteStory(familyId: string, storyId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/stories/${storyId}`, {
    method: "DELETE",
  });
}

export async function remoteAnalyzeSafety(payload: {
  text?: string;
  url?: string;
  sender?: string;
  channel?: "sms" | "phone" | "email" | "web" | "unknown";
  language?: SupportedLocale;
}) {
  return setuApiRequest<Row>("/api/v1/safety/analyze", {
    method: "POST",
    body: payload,
    timeoutMs: 42_000,
  });
}

export async function remoteShareSafetyAnalysis(
  analysisId: string,
  payload: { familyId: string; sharedWithUserId: string; note?: string },
) {
  return setuApiRequest<Row>(`/api/v1/safety/analyses/${analysisId}/share`, {
    method: "POST",
    body: payload,
  });
}

export async function remoteListStories(familyId: string) {
  return setuApiRequest<{ items?: Row[] }>(`/api/v1/families/${familyId}/stories`);
}

export async function remoteProcessStory(familyId: string, storyId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/stories/${storyId}/process`, {
    method: "POST",
    timeoutMs: 42_000,
  });
}

export async function remoteRetryStoryStep(storyId: string, stepKey: string) {
  return setuApiRequest<Row>(`/api/v1/stories/${storyId}/jobs/${stepKey}/retry`, {
    method: "POST",
    timeoutMs: 42_000,
  });
}

export async function remoteGetStoryNarrationAudio(storyId: string) {
  return setuApiRequest<{
    storyId?: string;
    bucket?: string;
    storageKey?: string;
    signedUrl?: string;
    mimeType?: string;
    provider?: string;
    language?: string;
    expiresInSeconds?: number;
  }>(`/api/v1/stories/${storyId}/narration-audio`);
}

export async function remoteExtractDocumentFile(formData: FormData, signal?: AbortSignal) {
  try {
    const resp = await fetch("/api/v1/documents/extract-file", {
      method: "POST",
      body: formData,
      signal,
    });
    const data = (await resp.json().catch(() => null)) as Row | null;
    if (!resp.ok || !data) {
      return {
        ok: false,
        data: null,
        error: {
          code: typeof data?.code === "string" ? data.code : `HTTP_${resp.status}`,
          message:
            typeof data?.message === "string"
              ? data.message
              : "Could not upload or extract document.",
          status: resp.status,
          retryable: resp.status >= 500,
        },
      };
    }
    return { ok: true, data, error: null };
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === "AbortError";
    return {
      ok: false,
      data: null,
      error: {
        code: aborted ? "ABORTED" : "NETWORK_ERROR",
        message: aborted ? "Upload cancelled." : "Unable to reach document extraction endpoint.",
        status: aborted ? 499 : 502,
        retryable: !aborted,
      },
    };
  }
}

export async function remoteGetDocumentDownloadUrl(docId: string) {
  return setuApiRequest<{
    documentId?: string;
    signedDownloadUrl?: string | null;
    expiresInSeconds?: number | null;
    note?: string | null;
  }>(`/api/v1/documents/${docId}/download-url`);
}

export async function remoteRunDocumentOcr(docId: string) {
  return setuApiRequest<Row>(`/api/v1/documents/${docId}/ocr-job`, {
    method: "POST",
    timeoutMs: 42_000,
  });
}

export async function remoteAskDocument(
  docId: string,
  question: string,
  language: SupportedLocale = "en-IN",
) {
  return setuApiRequest<Row>(`/api/v1/documents/${docId}/ask`, {
    method: "POST",
    body: { question, language },
    timeoutMs: 42_000,
  });
}

export async function remoteUpdateCommitment(
  familyId: string,
  commitmentId: string,
  payload: {
    title?: string;
    requestedBy?: string;
    dueLabel?: string;
    category?: CommitmentItem["category"];
    visibility?: "family" | "private";
  },
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/commitments/${commitmentId}`, {
    method: "PATCH",
    body: payload,
  });
}

export async function remoteUpdateMemory(
  familyId: string,
  memoryId: string,
  payload: {
    title?: string;
    translatedText?: string;
    visibility?: "family" | "private";
    tags?: string[];
  },
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/memories/${memoryId}`, {
    method: "PATCH",
    body: payload,
  });
}

export async function remoteListReminders(familyId: string) {
  return setuApiRequest<{ items?: Row[] }>(`/api/v1/families/${familyId}/reminders`);
}

export async function remoteCreateReminder(
  familyId: string,
  payload: {
    title: string;
    scheduleLabel: string;
    channel?: "in-app" | "push";
    category?: "medication" | "appointment" | "birthday" | "bill" | "general";
    enabled?: boolean;
  },
) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/reminders`, {
    method: "POST",
    body: payload,
  });
}

export async function remoteDeleteReminder(familyId: string, reminderId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/reminders/${reminderId}`, {
    method: "DELETE",
  });
}

export async function remoteDeliverReminder(familyId: string, reminderId: string) {
  return setuApiRequest<Row>(`/api/v1/families/${familyId}/reminders/${reminderId}/deliver`, {
    method: "POST",
  });
}

export async function remoteRequestDataExport() {
  return setuApiRequest<Row>("/api/v1/me/export-requests", { method: "POST" });
}

export async function remoteRequestAccountDeletion(
  scope: "account" | "family_data" | "voice_assets" | "documents" = "account",
  reason?: string,
) {
  return setuApiRequest<Row>("/api/v1/me/deletion-requests", {
    method: "POST",
    body: { scope, ...(reason ? { reason } : {}) },
  });
}

export async function remoteListFunActivities() {
  return setuApiRequest<Row>("/api/v1/fun/activities");
}

export async function remoteUploadMemoryAudio(
  familyId: string,
  memoryId: string,
  blob: Blob,
  fileName = "memory-voice.webm",
) {
  const fd = new FormData();
  fd.append("file", new File([blob], fileName, { type: blob.type || "audio/webm" }));
  try {
    const resp = await fetch(`/api/v1/families/${familyId}/memories/${memoryId}/audio`, {
      method: "POST",
      body: fd,
    });
    const data = (await resp.json().catch(() => null)) as Row | null;
    if (!resp.ok || !data) {
      return {
        ok: false,
        data: null,
        error: {
          code: typeof data?.code === "string" ? data.code : `HTTP_${resp.status}`,
          message:
            typeof data?.message === "string"
              ? data.message
              : "Could not upload voice memory audio.",
          status: resp.status,
          retryable: resp.status >= 500,
        },
      };
    }
    return { ok: true, data, error: null };
  } catch {
    return {
      ok: false,
      data: null,
      error: {
        code: "NETWORK_ERROR",
        message: "Unable to upload memory audio right now.",
        status: 502,
        retryable: true,
      },
    };
  }
}

export async function remoteGetMemoryAudioUrl(familyId: string, memoryId: string) {
  return setuApiRequest<{
    assetId?: string;
    signedUrl?: string;
    mimeType?: string;
    expiresInSeconds?: number;
  }>(`/api/v1/families/${familyId}/memories/${memoryId}/audio-url`);
}

export async function remoteCompareDocuments(documentAId: string, documentBId: string) {
  return setuApiRequest<Row>("/api/v1/documents/compare", {
    method: "POST",
    body: { documentAId, documentBId },
  });
}

export async function remoteDeleteSafety(analysisId: string) {
  return setuApiRequest<Row>(`/api/v1/safety/analyses/${analysisId}`, { method: "DELETE" });
}

export async function remoteDeleteDocument(docId: string) {
  return setuApiRequest<Row>(`/api/v1/documents/${docId}`, { method: "DELETE" });
}

export async function remoteMarkNotificationRead(id: string) {
  return setuApiRequest<Row>(`/api/v1/notifications/${id}/read`, { method: "PATCH" });
}

export async function remoteMarkAllNotificationsRead() {
  return setuApiRequest<Row>("/api/v1/notifications/read-all", { method: "PATCH" });
}

export async function remoteUpdateProfile(payload: {
  displayName?: string;
  preferredLanguage?: SupportedLocale;
  timeZone?: string;
  theme?: "dark" | "light" | "system";
  accessibility?: {
    largeText: boolean;
    simplifiedMode: boolean;
    reducedMotion: boolean;
    highContrast: boolean;
  };
}) {
  return setuApiRequest<Row>("/api/v1/me/profile", { method: "PATCH", body: payload });
}

export async function remoteCreateTrustedContact(payload: {
  contactName: string;
  relationLabel: string;
  phoneNumber: string;
}) {
  return setuApiRequest<Row>("/api/v1/me/trusted-contacts", { method: "POST", body: payload });
}

export async function remoteDeleteTrustedContact(id: string) {
  return setuApiRequest<Row>(`/api/v1/me/trusted-contacts/${id}`, { method: "DELETE" });
}

export async function remoteUpdateConsent(purpose: string, granted: boolean) {
  return setuApiRequest<Row>(`/api/v1/me/consents/${purpose}`, {
    method: "PATCH",
    body: { granted },
  });
}
