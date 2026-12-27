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
    visibility: str(row.visibility, "family") === "private" ? "private" : "family",
    favorite: bool(row.favorite, false),
    tags: arrStr(row.tags),
    createdAt: str(row.created_at, new Date().toISOString()),
  };
}

function mapStory(row: Row): StoryProject {
  const stageRaw = str(row.overall_status, "draft");
  const transcript = str(row.original_transcript);
  const translation = str(row.english_translation);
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
    scenes: [],
    processingStages: [
      { key: "audio_received", label: "Audio received", status: "awaiting_backend" },
      {
        key: "speech_transcription",
        label: "Text transcript saved (Saaras STT awaiting key)",
        status: transcript ? "pending" : "awaiting_backend",
      },
      {
        key: "language_translation",
        label: "Translation (Mayura awaiting key)",
        status: translation ? "pending" : "awaiting_backend",
      },
      { key: "story_understanding", label: "Story understanding (Sarvam 105B)", status: "awaiting_backend" },
      { key: "scene_generation", label: "Scene generation", status: "awaiting_backend" },
      { key: "narration_generation", label: "Narration generation (Bulbul)", status: "awaiting_backend" },
      {
        key: "final_published",
        label: "Final story published",
        status: stageRaw === "published" ? "completed" : "pending",
      },
    ],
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
  return {
    id: str(row.id),
    fileName: str(row.file_name),
    fileType: str(row.mime_type, "application/pdf"),
    fileSizeBytes: num(row.size_bytes, 0),
    category: str(row.category, "general") as DocumentRecord["category"],
    visibility: str(row.visibility, "private") === "family" ? "family" : "private",
    extractedText: "",
    plainSummary: "Uploaded metadata stored privately. Extract text to review a summary.",
    detectedDates: [],
    detectedAmounts: [],
    importantClauses: [],
    questionsForPro: [],
    sourceLabel: "local-extraction",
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
  const [
    profileRes,
    familiesRes,
    consentsRes,
    safetyRes,
    docsRes,
    notifsRes,
    contactsRes,
    privacyRes,
  ] = await Promise.all([
    setuApiRequest<Row>("/api/v1/me/profile"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/families"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/me/consents"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/safety/history"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/documents"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/notifications"),
    setuApiRequest<{ items?: Row[] }>("/api/v1/me/trusted-contacts"),
    setuApiRequest<Row>("/api/v1/me/privacy"),
  ]);

  if (!familiesRes.ok) {
    return {
      ok: false,
      snapshot: null,
      error: familiesRes.error?.message || "Setu backend API is unreachable.",
      statusCode: familiesRes.error?.status ?? 0,
    };
  }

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
  language?: SupportedLocale;
}) {
  return setuApiRequest<Row>("/api/v1/safety/analyze", { method: "POST", body: payload });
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
