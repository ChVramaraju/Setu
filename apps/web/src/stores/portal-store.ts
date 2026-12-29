"use client";

import { create } from "zustand";
import type { SupportedLocale } from "@setu/shared-types";
import {
  analyzeSuspiciousContent,
  extractDocumentInsights,
} from "@/lib/portal/heuristics";
import { createRajuDemoSnapshot } from "@/lib/portal/demo-data";
import {
  mapStory,
  remoteAcceptMyInvitation,
  remoteAnalyzeSafety,
  remoteApproveStoryboard,
  remoteCreateCommitment,
  remoteCreateEvent,
  remoteCreateFamily,
  remoteCreateInvitation,
  remoteCreateMemory,
  remoteCreateMessage,
  remoteCreateStory,
  remoteCreateTrustedContact,
  remoteDeclineMyInvitation,
  remoteDeleteCommitment,
  remoteDeleteDocument,
  remoteDeleteEvent,
  remoteDeleteMemory,
  remoteDeleteSafety,
  remoteDeleteStory,
  remoteDeleteTrustedContact,
  remoteMarkAllNotificationsRead,
  remoteMarkNotificationRead,
  remoteResendInvitation,
  remoteRevokeInvitation,
  remoteToggleMemoryFavorite,
  remoteUpdateCommitment,
  remoteUpdateCommitmentStatus,
  remoteUpdateMemory,
  remoteUpdateProfile,
  remoteUploadMemoryAudio,
  STORY_STEP_LABELS,
} from "@/services/portal-sync";
import type {
  CareNoteEntry,
  CommitmentItem,
  ConversationMessage,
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
  PortalSnapshot,
  PortalUserSettings,
  RelationshipType,
  ScamCheckRecord,
  StoryProject,
} from "@/lib/portal/types";

const PRODUCTION_STORAGE_KEY = "setu_portal_state_v1";
const DEMO_STORAGE_KEY = "setu_demo_state_v1";

export type PortalStorageMode = "production" | "demo";

function keyForMode(mode: PortalStorageMode): string {
  return mode === "demo" ? DEMO_STORAGE_KEY : PRODUCTION_STORAGE_KEY;
}

function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

export const EMPTY_SETTINGS: PortalUserSettings = {
  displayName: "",
  preferredLanguage: "en-IN",
  timeZone: "Asia/Kolkata",
  theme: "dark",
  speakResponses: true,
  largeTextMode: false,
  simplifiedElderMode: false,
  reducedMotionPref: false,
  highContrastMode: false,
  notificationsEnabled: true,
  recordingConsentDefault: false,
  approvedLocationSharing: false,
  consents: {
    voice_processing: true,
    ai_assisted_features: true,
    family_info_sharing: true,
    notifications: true,
    whatsapp_notifications: false,
    voice_calling: false,
  },
  emergencyContacts: [],
  voiceCloningEnabled: false,
};

export function createEmptySnapshot(): PortalSnapshot {
  return {
    family: null,
    members: [],
    invitations: [],
    receivedInvitations: [],
    messages: [],
    commitments: [],
    events: [],
    memories: [],
    stories: [],
    scamChecks: [],
    documents: [],
    careNotes: [],
    notifications: [],
    conversation: [],
    settings: { ...EMPTY_SETTINGS },
  };
}

/**
 * Clearly labelled local preview dataset ONLY loaded when the user explicitly
 * clicks "Try sample local family". Never shown silently as real backend data.
 */
function createSamplePreviewSnapshot(currentDisplayName: string): PortalSnapshot {
  const familyId = "fam_sample_preview";
  const createdAt = nowIso();
  const displayName = currentDisplayName.trim() || "You";

  return {
    family: {
      id: familyId,
      name: "Sample Family Circle (Local Preview)",
      symbol: "bridge",
      createdAt,
      isSamplePreview: true,
    },
    members: [
      {
        id: "mem_self",
        familyId,
        name: displayName,
        relationship: "Son",
        role: "admin",
        preferredLanguage: "en-IN",
        status: "active",
        shareMemories: true,
        shareBriefings: true,
        shareSafetyAlerts: true,
        isCurrentUser: true,
        joinedAt: createdAt,
      },
      {
        id: "mem_thatha",
        familyId,
        name: "Thatha (Sample)",
        relationship: "Grandfather",
        role: "adult",
        preferredLanguage: "te-IN",
        birthday: "08-14",
        bio: "Enjoys evening walks, Carnatic music, and sharing childhood village stories.",
        status: "active",
        shareMemories: true,
        shareBriefings: true,
        shareSafetyAlerts: true,
        joinedAt: createdAt,
      },
      {
        id: "mem_ammamma",
        familyId,
        name: "Ammamma (Sample)",
        relationship: "Grandmother",
        role: "adult",
        preferredLanguage: "te-IN",
        birthday: "01-01",
        bio: "Keeper of family festival recipes and Sankranti stories.",
        status: "active",
        shareMemories: true,
        shareBriefings: true,
        shareSafetyAlerts: true,
        joinedAt: createdAt,
      },
      {
        id: "mem_amma",
        familyId,
        name: "Amma (Sample)",
        relationship: "Mother",
        role: "guardian",
        preferredLanguage: "te-IN",
        bio: "Organizes family celebrations and weekly Sunday calls.",
        status: "active",
        shareMemories: true,
        shareBriefings: true,
        shareSafetyAlerts: true,
        joinedAt: createdAt,
      },
      {
        id: "mem_nanna",
        familyId,
        name: "Nanna (Sample)",
        relationship: "Father",
        role: "guardian",
        preferredLanguage: "en-IN",
        bio: "Tracks household documents and morning temple walks.",
        status: "active",
        shareMemories: true,
        shareBriefings: true,
        shareSafetyAlerts: true,
        joinedAt: createdAt,
      },
    ],
    invitations: [],
    messages: [
      {
        id: "msg_sample_1",
        familyId,
        senderId: "mem_amma",
        senderName: "Amma (Sample)",
        kind: "voice",
        originalLanguage: "te-IN",
        content: "ఈ వారం ఇంటికి వచ్చేటప్పుడు మందులు తీసుకురండి.",
        translatedContent:
          "Please bring the medicines when you come home this weekend. (Sample preview note)",
        heard: false,
        createdAt,
      },
      {
        id: "msg_sample_2",
        familyId,
        senderId: "mem_ammamma",
        senderName: "Ammamma (Sample)",
        kind: "announcement",
        originalLanguage: "en-IN",
        content: "Saved a short Sankranti courtyard story in StoryWorld for everyone to read.",
        heard: true,
        createdAt,
      },
    ],
    commitments: [
      {
        id: "com_sample_1",
        familyId,
        title: "Bring monthly medicines on weekend visit",
        requestedBy: "Amma (Sample)",
        ownerName: displayName,
        dueLabel: "This Saturday",
        category: "promise",
        visibility: "family",
        status: "pending",
        sourceLabel: "Sample Family Connect note",
        createdAt,
      },
      {
        id: "com_sample_2",
        familyId,
        title: "Review LIC policy renewal notice together",
        requestedBy: "Nanna (Sample)",
        ownerName: displayName,
        dueLabel: "Next Tuesday",
        category: "bill",
        visibility: "family",
        status: "pending",
        sourceLabel: "Sample reminder",
        createdAt,
      },
      {
        id: "com_sample_3",
        familyId,
        title: "Help Ammamma finish recording her Sankranti story",
        requestedBy: "Ammamma (Sample)",
        ownerName: displayName,
        dueLabel: "Sunday evening",
        category: "follow-up",
        visibility: "family",
        status: "pending",
        sourceLabel: "StoryWorld sample",
        createdAt,
      },
    ],
    events: [
      {
        id: "evt_sample_1",
        familyId,
        title: "Nanna's routine checkup (Sample)",
        dateLabel: "Tomorrow · 11:00 AM",
        isoDate: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
        category: "appointment",
        visibility: "family",
        notes: "Carry previous lab folder for the doctor.",
        createdAt,
      },
      {
        id: "evt_sample_2",
        familyId,
        title: "Sunday family video call (Sample)",
        dateLabel: "Sunday · 6:00 PM",
        isoDate: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10),
        category: "gathering",
        visibility: "family",
        notes: "Share screenshots of the new storybook draft.",
        createdAt,
      },
      {
        id: "evt_sample_3",
        familyId,
        title: "Ammamma's birthday (Sample)",
        dateLabel: "Jan 01 · All day",
        isoDate: "2027-01-01",
        category: "birthday",
        visibility: "family",
        createdAt,
      },
    ],
    memories: [
      {
        id: "mry_sample_1",
        familyId,
        title: "Ammamma's Sankranti Courtyard Morning",
        category: "story",
        creatorName: "Ammamma (Sample)",
        originalLanguage: "te-IN",
        originalText:
          "సంక్రాంతి ఉదయం ఇంటి ముందు రంగురంగుల ముగ్గులు వేసి, అమ్మతో కలిసి నువ్వుల లడ్డూలు చేసేవాళ్ళం.",
        translatedText:
          "On Sankranti morning we drew colourful muggu patterns outside our courtyard and made sesame laddoos together before sunrise. (Sample preview)",
        imageUrl: "/images/landing/storyworld-grandmother.jpg",
        visibility: "family",
        tags: ["festival", "sankranti", "tradition"],
        createdAt,
      },
      {
        id: "mry_sample_2",
        familyId,
        title: "Evening Tea Under the Mango Tree",
        category: "photo",
        creatorName: "Thatha (Sample)",
        originalLanguage: "en-IN",
        originalText:
          "Three generations sitting together on the veranda while stories drifted well past dusk.",
        imageUrl: "/images/landing/memory-tree.jpg",
        visibility: "family",
        tags: ["family", "veranda", "childhood"],
        createdAt,
      },
    ],
    stories: [
      {
        id: "sty_sample_1",
        familyId,
        title: "Ammamma's Story of Sankranti",
        narratorName: "Ammamma (Sample)",
        originalLanguage: "te-IN",
        originalTranscript:
          "సంక్రాంతి ఉదయం ముగ్గులు, గాలిపటాలు మరియు కుటుంబమంతా కలిసి చేసే భోజనం ఎప్పుడూ నాకు గుర్తుంటాయి.",
        englishTranslation:
          "I will always remember Sankranti mornings — fresh muggu patterns at the doorstep, kites rising above the terrace, and the whole family gathering for a warm lunch.",
        summary: "A gentle family memory about Sankranti rituals, shared cooking, and togetherness.",
        scenes: [
          {
            id: "sc_1",
            title: "Dawn at the Courtyard",
            caption: "Grandmother recalls drawing delicate muggu patterns before the sun rose.",
            imageUrl: "/images/landing/storyworld-grandmother.jpg",
            aiLabelled: true,
          },
          {
            id: "sc_2",
            title: "Under the Family Tree",
            caption: "Cousins and grandparents gathering together under golden afternoon light.",
            imageUrl: "/images/landing/storyworld-frames.jpg",
            aiLabelled: true,
          },
          {
            id: "sc_3",
            title: "Across Every Generation",
            caption: "Passing stories and warmth forward to the youngest member of the family.",
            imageUrl: "/images/landing/sunset-family-cta-v2.jpg",
            aiLabelled: true,
          },
        ],
        consentRecorded: true,
        storyboardApproved: true,
        visibility: "family",
        createdAt,
      },
    ],
    scamChecks: [],
    documents: [],
    notifications: [
      {
        id: "ntf_sample_1",
        title: "Local preview dataset active",
        detail: "These sample entries stay strictly in your browser and are never synced to a server.",
        href: "/app/you",
        read: false,
        createdAt,
      },
      {
        id: "ntf_sample_2",
        title: "Unheard sample voice note",
        detail: "Amma (Sample) left a translated note waiting in Family Connect.",
        href: "/app/family",
        read: false,
        createdAt,
      },
    ],
    conversation: [],
    settings: {
      ...EMPTY_SETTINGS,
      displayName,
    },
  };
}

function readPersistedSnapshot(mode: PortalStorageMode): PortalSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(keyForMode(mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PortalSnapshot>;
    return {
      ...createEmptySnapshot(),
      ...parsed,
      settings: {
        ...EMPTY_SETTINGS,
        ...(parsed.settings ?? {}),
        // Enforce safety invariant: voice cloning stays locked OFF
        voiceCloningEnabled: false,
      },
    };
  } catch {
    return null;
  }
}

function persistSnapshot(snapshot: PortalSnapshot, mode: PortalStorageMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(keyForMode(mode), JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export interface PortalStoreState extends PortalSnapshot {
  hydrated: boolean;
  mode: PortalStorageMode;
  remoteSyncActive: boolean;
  remoteSyncError: string | null;
  hydrate: (initialDisplayName?: string, mode?: PortalStorageMode, authenticated?: boolean) => void;
  setRemoteSyncStatus: (active: boolean, error?: string | null) => void;
  loadSampleFamilyPreview: () => void;
  restoreDemoData: () => void;
  resetWorkspace: () => void;
  exportSnapshotJson: () => string;

  // Family & Members
  createFamily: (name: string, symbol: FamilySpace["symbol"]) => void;
  updateFamily: (patch: Partial<Pick<FamilySpace, "name" | "symbol" | "photoUrl">>) => void;
  addMemberDirect: (input: {
    name: string;
    relationship: RelationshipType;
    customRelationship?: string;
    role: FamilyRole;
    preferredLanguage: SupportedLocale;
    birthday?: string;
    bio?: string;
  }) => void;
  updateMember: (memberId: string, patch: Partial<FamilyMember>) => void;
  removeMember: (memberId: string) => void;

  // Invitations
  createInvitation: (input: {
    recipientName: string;
    recipientEmail: string;
    relationship: RelationshipType;
    role: FamilyRole;
    expiresInDays?: number;
  }) => FamilyInvitation;
  createInvitationRemote: (input: {
    recipientName: string;
    recipientEmail: string;
    relationship: RelationshipType;
    role: FamilyRole;
    expiresInDays?: number;
  }) => Promise<{ ok: boolean; invitation?: FamilyInvitation; error?: string; code?: string }>;
  revokeInvitation: (invitationId: string) => void;
  resendInvitation: (invitationId: string) => void;
  resendInvitationRemote: (
    invitationId: string,
  ) => Promise<{ ok: boolean; invitation?: FamilyInvitation; error?: string }>;
  acceptReceivedInvitation: (invitationId: string) => Promise<{ ok: boolean; error?: string }>;
  declineReceivedInvitation: (invitationId: string) => Promise<{ ok: boolean; error?: string }>;
  respondToInvitation: (invitationId: string, status: "accepted" | "rejected" | "cancelled") => void;
  acceptInvitationByToken: (token: string, accepterName: string) => { ok: boolean; reason?: string };

  // Messages (Family Connect)
  addMessage: (input: {
    senderName: string;
    kind: FamilyMessage["kind"];
    originalLanguage: SupportedLocale;
    content: string;
    translatedContent?: string;
    audioDataUrl?: string;
  }) => void;
  markMessageHeard: (messageId: string) => void;

  // Commitments & Events (Care)
  addCommitment: (input: {
    title: string;
    requestedBy?: string;
    ownerName: string;
    dueLabel: string;
    category: CommitmentItem["category"];
    visibility?: "family" | "private";
    sourceLabel?: string;
  }) => void;
  updateCommitment: (commitmentId: string, patch: Partial<Pick<CommitmentItem, "title" | "dueLabel" | "ownerName" | "category" | "status">>) => void;
  cancelCommitment: (commitmentId: string) => void;
  toggleCommitmentStatus: (commitmentId: string) => void;
  deleteCommitment: (commitmentId: string) => void;

  addCareNote: (author: string, text: string) => void;
  deleteCareNote: (noteId: string) => void;
  addEmergencyContact: (contact: Omit<EmergencyContactEntry, "id">) => void;
  removeEmergencyContact: (contactId: string) => void;

  addEvent: (input: {
    title: string;
    dateLabel: string;
    isoDate: string;
    category: FamilyEvent["category"];
    visibility?: "family" | "private";
    notes?: string;
  }) => void;
  deleteEvent: (eventId: string) => void;

  // Memories & StoryWorld
  addMemory: (input: {
    title: string;
    category: MemoryCategory;
    creatorName: string;
    originalLanguage: SupportedLocale;
    originalText: string;
    translatedText?: string;
    audioDataUrl?: string;
    audioBlob?: Blob;
    imageUrl?: string;
    visibility: "family" | "private";
    tags: string[];
  }) => void;
  updateMemory: (
    memoryId: string,
    patch: Partial<Pick<MemoryEntry, "title" | "translatedText" | "visibility" | "tags">>,
  ) => void;
  toggleMemoryFavorite: (memoryId: string) => void;
  deleteMemory: (memoryId: string) => void;

  addStoryProject: (input: {
    title: string;
    narratorName: string;
    originalLanguage: SupportedLocale;
    originalAudioUrl?: string;
    originalTranscript: string;
    englishTranslation: string;
    consentRecorded: boolean;
    visibility: "family" | "private";
  }) => StoryProject;
  createStoryProjectRemote: (input: {
    title: string;
    narratorName: string;
    originalLanguage: SupportedLocale;
    originalAudioUrl?: string;
    originalTranscript: string;
    englishTranslation: string;
    consentRecorded: boolean;
    visibility: "family" | "private";
  }) => Promise<{ ok: boolean; story?: StoryProject; error?: string }>;
  reconcileStory: (storyId: string, patch: Partial<StoryProject>) => void;
  updateStoryProcessingStep: (
    storyId: string,
    step: NonNullable<StoryProject["processingStages"]>[number],
  ) => void;
  approveStoryboard: (storyId: string) => void;
  deleteStoryProject: (storyId: string) => void;

  // Safety (Scam Shield)
  runScamCheck: (
    submittedText: string,
    imagePreviewName?: string,
    submittedUrl?: string,
    meta?: { sender?: string; channel?: "sms" | "phone" | "email" | "web" | "unknown" },
  ) => ScamCheckRecord;
  shareScamCheck: (checkId: string, memberName: string) => void;
  deleteScamCheck: (checkId: string) => void;

  // Documents
  addDocument: (input: {
    fileName: string;
    fileType: string;
    fileSizeBytes: number;
    rawText: string;
    visibility: "private" | "family";
    summaryLanguage?: SupportedLocale;
  }) => DocumentRecord;
  deleteDocument: (docId: string) => void;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Conversation
  appendConversationMessage: (msg: Omit<ConversationMessage, "id" | "timestamp">) => void;
  clearConversation: () => void;

  // Settings
  updateSettings: (patch: Partial<Omit<PortalUserSettings, "voiceCloningEnabled">>) => void;
}

function extractSnapshot(s: PortalStoreState): PortalSnapshot {
  return {
    family: s.family,
    members: s.members,
    invitations: s.invitations,
    receivedInvitations: s.receivedInvitations ?? [],
    messages: s.messages,
    commitments: s.commitments,
    events: s.events,
    memories: s.memories,
    stories: s.stories,
    scamChecks: s.scamChecks,
    documents: s.documents,
    careNotes: s.careNotes ?? [],
    notifications: s.notifications,
    conversation: s.conversation,
    settings: s.settings,
  };
}

function commit<K extends keyof PortalSnapshot>(
  set: (partial: Partial<PortalStoreState>) => void,
  get: () => PortalStoreState,
  patch: Pick<PortalSnapshot, K> | Partial<PortalSnapshot>,
): void {
  const state = get();
  const mode = state.mode;
  const next: PortalSnapshot = {
    ...extractSnapshot(state),
    ...patch,
  };
  // Never mirror authenticated production customer records into browser localStorage.
  if (!state.remoteSyncActive || mode === "demo") {
    persistSnapshot(next, mode);
  }
  set(patch as Partial<PortalStoreState>);
}

function handleRemoteResult(
  set: (partial: Partial<PortalStoreState>) => void,
  res: { ok: boolean; error: { message: string } | null },
  onOk?: () => void,
): void {
  if (!res.ok) {
    set({ remoteSyncError: res.error?.message || "Failed to save change to backend API." });
    return;
  }
  set({ remoteSyncError: null });
  onOk?.();
}

export const usePortalStore = create<PortalStoreState>((set, get) => ({
  ...createEmptySnapshot(),
  hydrated: false,
  mode: "production",
  remoteSyncActive: false,
  remoteSyncError: null,

  setRemoteSyncStatus: (active, error = null) => set({ remoteSyncActive: active, remoteSyncError: error }),

  hydrate: (initialDisplayName, requestedMode = "production", authenticated = false) => {
    if (get().hydrated && get().mode === requestedMode) return;
    // Never load stale localStorage preview data for an authenticated production session.
    const skipLocal = requestedMode === "production" && authenticated;
    const saved = skipLocal ? null : readPersistedSnapshot(requestedMode);
    const base =
      saved ??
      (requestedMode === "demo" ? createRajuDemoSnapshot() : createEmptySnapshot());
    if (requestedMode === "demo" && !saved) {
      persistSnapshot(base, "demo");
    }
    if (requestedMode !== "demo" && initialDisplayName && !base.settings.displayName) {
      base.settings = { ...base.settings, displayName: initialDisplayName };
    }
    set({ ...base, hydrated: true, mode: requestedMode });
  },

  loadSampleFamilyPreview: () => {
    const mode = get().mode;
    const sample =
      mode === "demo"
        ? createRajuDemoSnapshot()
        : createSamplePreviewSnapshot(get().settings.displayName);
    persistSnapshot(sample, mode);
    set({ ...sample, hydrated: true });
  },

  restoreDemoData: () => {
    const demo = createRajuDemoSnapshot();
    persistSnapshot(demo, "demo");
    set({ ...demo, hydrated: true, mode: "demo" });
  },

  resetWorkspace: () => {
    const mode = get().mode;
    const next = mode === "demo" ? createRajuDemoSnapshot() : createEmptySnapshot();
    persistSnapshot(next, mode);
    set({ ...next, hydrated: true });
  },

  exportSnapshotJson: () => JSON.stringify(extractSnapshot(get()), null, 2),

  createFamily: (name, symbol) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const createdAt = nowIso();
    const family: FamilySpace = {
      id: uid("fam"),
      name: cleanName,
      symbol,
      createdAt,
      isSamplePreview: false,
    };
    const selfName = get().settings.displayName.trim() || "You";
    const selfMember: FamilyMember = {
      id: uid("mem"),
      familyId: family.id,
      name: selfName,
      relationship: "Custom",
      customRelationship: "Family Admin",
      role: "admin",
      preferredLanguage: get().settings.preferredLanguage,
      status: "active",
      shareMemories: true,
      shareBriefings: true,
      shareSafetyAlerts: true,
      isCurrentUser: true,
      joinedAt: createdAt,
    };
    commit(set, get, {
      family,
      members: [selfMember],
      notifications: [
        {
          id: uid("ntf"),
          title: `Created "${cleanName}"`,
          detail: "Invite relatives with expiring links whenever you are ready.",
          href: "/app/family",
          read: false,
          createdAt,
        },
        ...get().notifications,
      ],
    });
    if (get().remoteSyncActive) {
      void remoteCreateFamily({
        name: cleanName,
        symbol,
        defaultLanguage: get().settings.preferredLanguage,
      }).then((res) => {
        handleRemoteResult(set, res, () => {
          const serverId = typeof res.data?.id === "string" ? res.data.id : null;
          if (!serverId) return;
          set({
            family: get().family ? { ...get().family!, id: serverId } : null,
            members: get().members.map((m) => ({ ...m, familyId: serverId })),
          });
        });
      });
    }
  },

  updateFamily: (patch) => {
    const fam = get().family;
    if (!fam) return;
    commit(set, get, { family: { ...fam, ...patch } });
  },

  addMemberDirect: (input) => {
    const fam = get().family;
    const familyId = fam?.id ?? uid("fam");
    const createdAt = nowIso();
    const nextFamily =
      fam ?? {
        id: familyId,
        name: "My Family Circle",
        symbol: "bridge" as const,
        createdAt,
        isSamplePreview: false,
      };
    const member: FamilyMember = {
      id: uid("mem"),
      familyId,
      name: input.name.trim(),
      relationship: input.relationship,
      customRelationship: input.customRelationship?.trim(),
      role: input.role,
      preferredLanguage: input.preferredLanguage,
      birthday: input.birthday?.trim() || undefined,
      bio: input.bio?.trim() || undefined,
      status: "active",
      shareMemories: true,
      shareBriefings: true,
      shareSafetyAlerts: true,
      joinedAt: createdAt,
    };
    commit(set, get, {
      family: nextFamily,
      members: [...get().members, member],
    });
  },

  updateMember: (memberId, patch) => {
    commit(set, get, {
      members: get().members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
    });
  },

  removeMember: (memberId) => {
    commit(set, get, {
      members: get().members.filter((m) => m.id !== memberId),
    });
  },

  createInvitation: ({ recipientName, recipientEmail, relationship, role, expiresInDays = 7 }) => {
    const fam = get().family;
    const createdAt = nowIso();
    const familyId = fam?.id ?? uid("fam");
    const inv: FamilyInvitation = {
      id: uid("inv"),
      familyId,
      token: uid("tok") + Math.random().toString(36).slice(2, 10),
      recipientName: recipientName.trim(),
      recipientEmail: recipientEmail.trim().toLowerCase(),
      relationship,
      role,
      status: "pending",
      emailSent: false,
      emailDeliveryStatus: "email_provider_not_configured",
      createdAt,
      expiresAt: new Date(Date.now() + expiresInDays * 86_400_000).toISOString(),
    };
    const nextFamily =
      fam ?? {
        id: familyId,
        name: "My Family Circle",
        symbol: "bridge" as const,
        createdAt,
        isSamplePreview: false,
      };
    commit(set, get, {
      family: nextFamily,
      invitations: [inv, ...get().invitations],
    });
    if (get().remoteSyncActive && fam) {
      void remoteCreateInvitation(fam.id, {
        recipientName: inv.recipientName,
        recipientEmail: inv.recipientEmail,
        relationship: inv.relationship,
        role: inv.role,
        expiresInDays,
      }).then((res) => {
        if (!res.ok) {
          set({
            invitations: get().invitations.filter((item) => item.id !== inv.id),
            remoteSyncError: res.error?.message || "Could not create invitation.",
          });
          return;
        }
        set({ remoteSyncError: null });
        const serverId = typeof res.data?.id === "string" ? res.data.id : null;
        const serverToken =
          typeof res.data?.inviteToken === "string" ? res.data.inviteToken : null;
        const serverExp =
          typeof res.data?.expires_at === "string" ? res.data.expires_at : inv.expiresAt;
        const emailSent =
          typeof res.data?.emailSent === "boolean" ? res.data.emailSent : false;
        const emailDeliveryStatus =
          typeof res.data?.emailDeliveryStatus === "string"
            ? res.data.emailDeliveryStatus
            : "email_provider_not_configured";
        if (!serverId) return;
        set({
          invitations: get().invitations.map((item) =>
            item.id === inv.id
              ? {
                  ...item,
                  id: serverId,
                  token: serverToken ?? item.token,
                  expiresAt: serverExp,
                  emailSent,
                  emailDeliveryStatus,
                }
              : item,
          ),
        });
      });
    }
    return inv;
  },

  createInvitationRemote: async ({
    recipientName,
    recipientEmail,
    relationship,
    role,
    expiresInDays = 7,
  }) => {
    const state = get();
    const fam = state.family;
    if (!state.remoteSyncActive || state.mode === "demo" || !fam) {
      const localInv = state.createInvitation({
        recipientName,
        recipientEmail,
        relationship,
        role,
        expiresInDays,
      });
      return { ok: true, invitation: localInv };
    }
    const cleanEmail = recipientEmail.trim().toLowerCase();
    const res = await remoteCreateInvitation(fam.id, {
      recipientName: recipientName.trim(),
      recipientEmail: cleanEmail,
      relationship,
      role,
      expiresInDays,
    });
    if (!res.ok || !res.data) {
      const msg = res.error?.message || "Could not create invitation.";
      set({ remoteSyncError: msg });
      return { ok: false, error: msg, code: res.error?.code };
    }
    const created: FamilyInvitation = {
      id: typeof res.data.id === "string" ? res.data.id : uid("inv"),
      familyId: fam.id,
      token:
        typeof res.data.inviteToken === "string" ? res.data.inviteToken : String(res.data.id ?? ""),
      recipientName:
        typeof res.data.recipient_name === "string"
          ? res.data.recipient_name
          : recipientName.trim(),
      recipientEmail:
        typeof res.data.recipient_email === "string" ? res.data.recipient_email : cleanEmail,
      relationship,
      role,
      status: "pending",
      emailSent: typeof res.data.emailSent === "boolean" ? res.data.emailSent : false,
      emailDeliveryStatus:
        typeof res.data.emailDeliveryStatus === "string"
          ? res.data.emailDeliveryStatus
          : "email_provider_not_configured",
      createdAt:
        typeof res.data.created_at === "string" ? res.data.created_at : nowIso(),
      expiresAt:
        typeof res.data.expires_at === "string"
          ? res.data.expires_at
          : new Date(Date.now() + expiresInDays * 86_400_000).toISOString(),
    };
    set({
      remoteSyncError: null,
      invitations: [created, ...get().invitations.filter((i) => i.id !== created.id)],
    });
    return { ok: true, invitation: created };
  },

  revokeInvitation: (invitationId) => {
    const famId = get().family?.id;
    commit(set, get, {
      invitations: get().invitations.map((inv) =>
        inv.id === invitationId ? { ...inv, status: "revoked" as const } : inv,
      ),
    });
    if (get().remoteSyncActive && famId) {
      void remoteRevokeInvitation(famId, invitationId).then((res) => handleRemoteResult(set, res));
    }
  },

  resendInvitation: (invitationId) => {
    const famId = get().family?.id;
    const expiresAt = new Date(Date.now() + 7 * 86_400_000).toISOString();
    commit(set, get, {
      invitations: get().invitations.map((inv) =>
        inv.id === invitationId
          ? {
              ...inv,
              status: "pending" as const,
              expiresAt,
              emailSent: false,
              emailDeliveryStatus: "email_provider_not_configured",
            }
          : inv,
      ),
    });
    if (get().remoteSyncActive && famId) {
      void remoteResendInvitation(famId, invitationId).then((res) => {
        handleRemoteResult(set, res, () => {
          const newToken =
            typeof res.data?.inviteToken === "string" ? res.data.inviteToken : undefined;
          const newExp =
            typeof res.data?.expires_at === "string" ? res.data.expires_at : expiresAt;
          set({
            invitations: get().invitations.map((inv) =>
              inv.id === invitationId
                ? {
                    ...inv,
                    status: "pending" as const,
                    expiresAt: newExp,
                    token: newToken ?? inv.token,
                    emailSent:
                      typeof res.data?.emailSent === "boolean" ? res.data.emailSent : false,
                    emailDeliveryStatus:
                      typeof res.data?.emailDeliveryStatus === "string"
                        ? res.data.emailDeliveryStatus
                        : "email_provider_not_configured",
                  }
                : inv,
            ),
          });
        });
      });
    }
  },

  resendInvitationRemote: async (invitationId) => {
    const state = get();
    const famId = state.family?.id;
    if (!state.remoteSyncActive || state.mode === "demo" || !famId) {
      state.resendInvitation(invitationId);
      const inv = get().invitations.find((i) => i.id === invitationId);
      return { ok: true, invitation: inv };
    }
    const res = await remoteResendInvitation(famId, invitationId);
    if (!res.ok || !res.data) {
      const msg = res.error?.message || "Could not refresh invitation.";
      set({ remoteSyncError: msg });
      return { ok: false, error: msg };
    }
    let updatedInv: FamilyInvitation | undefined;
    set({
      remoteSyncError: null,
      invitations: get().invitations.map((inv) => {
        if (inv.id !== invitationId) return inv;
        updatedInv = {
          ...inv,
          status: "pending",
          expiresAt:
            typeof res.data?.expires_at === "string" ? res.data.expires_at : inv.expiresAt,
          token: typeof res.data?.inviteToken === "string" ? res.data.inviteToken : inv.token,
          emailSent: typeof res.data?.emailSent === "boolean" ? res.data.emailSent : false,
          emailDeliveryStatus:
            typeof res.data?.emailDeliveryStatus === "string"
              ? res.data.emailDeliveryStatus
              : "email_provider_not_configured",
        };
        return updatedInv;
      }),
    });
    return { ok: true, invitation: updatedInv };
  },

  acceptReceivedInvitation: async (invitationId) => {
    const res = await remoteAcceptMyInvitation(invitationId);
    if (!res.ok) {
      const msg = res.error?.message || "Could not accept this invitation.";
      set({ remoteSyncError: msg });
      return { ok: false, error: msg };
    }
    set({
      remoteSyncError: null,
      receivedInvitations: (get().receivedInvitations ?? []).filter(
        (inv) => inv.id !== invitationId,
      ),
    });
    return { ok: true };
  },

  declineReceivedInvitation: async (invitationId) => {
    const res = await remoteDeclineMyInvitation(invitationId);
    if (!res.ok) {
      const msg = res.error?.message || "Could not decline this invitation.";
      set({ remoteSyncError: msg });
      return { ok: false, error: msg };
    }
    set({
      remoteSyncError: null,
      receivedInvitations: (get().receivedInvitations ?? []).filter(
        (inv) => inv.id !== invitationId,
      ),
    });
    return { ok: true };
  },

  respondToInvitation: (invitationId, status) => {
    commit(set, get, {
      invitations: get().invitations.map((inv) =>
        inv.id === invitationId ? { ...inv, status } : inv,
      ),
    });
  },

  acceptInvitationByToken: (token, accepterName) => {
    const inv = get().invitations.find((i) => i.token === token);
    if (!inv) return { ok: false, reason: "Invitation link was not found in this browser workspace." };
    if (inv.status === "revoked") return { ok: false, reason: "This invitation was revoked." };
    if (inv.status === "accepted") return { ok: false, reason: "This invitation has already been accepted." };
    if (new Date(inv.expiresAt).getTime() < Date.now()) {
      commit(set, get, {
        invitations: get().invitations.map((i) =>
          i.id === inv.id ? { ...i, status: "expired" as const } : i,
        ),
      });
      return { ok: false, reason: "This invitation link has expired." };
    }
    const createdAt = nowIso();
    const newMember: FamilyMember = {
      id: uid("mem"),
      familyId: inv.familyId,
      name: accepterName.trim() || inv.recipientName,
      relationship: inv.relationship,
      role: inv.role,
      preferredLanguage: "en-IN",
      status: "active",
      shareMemories: true,
      shareBriefings: true,
      shareSafetyAlerts: true,
      joinedAt: createdAt,
    };
    commit(set, get, {
      invitations: get().invitations.map((i) =>
        i.id === inv.id ? { ...i, status: "accepted" as const } : i,
      ),
      members: [...get().members, newMember],
    });
    return { ok: true };
  },

  addMessage: (input) => {
    const fam = get().family;
    const msg: FamilyMessage = {
      id: uid("msg"),
      familyId: fam?.id ?? "local",
      senderId: "self",
      senderName: input.senderName.trim() || get().settings.displayName || "You",
      kind: input.kind,
      originalLanguage: input.originalLanguage,
      content: input.content.trim(),
      translatedContent: input.translatedContent?.trim() || undefined,
      audioDataUrl: input.audioDataUrl,
      heard: input.kind !== "voice",
      createdAt: nowIso(),
    };
    commit(set, get, { messages: [msg, ...get().messages] });
    if (get().remoteSyncActive && fam) {
      void remoteCreateMessage(fam.id, {
        kind: msg.kind,
        originalLanguage: msg.originalLanguage,
        originalContent: msg.content,
        translatedContent: msg.translatedContent,
      }).then((res) => handleRemoteResult(set, res));
    }
  },

  markMessageHeard: (messageId) => {
    commit(set, get, {
      messages: get().messages.map((m) => (m.id === messageId ? { ...m, heard: true } : m)),
    });
  },

  addCommitment: (input) => {
    const item: CommitmentItem = {
      id: uid("com"),
      familyId: get().family?.id ?? "local",
      title: input.title.trim(),
      requestedBy: input.requestedBy?.trim() || undefined,
      ownerName: input.ownerName.trim() || get().settings.displayName || "You",
      dueLabel: input.dueLabel.trim() || "Upcoming",
      category: input.category,
      visibility: input.visibility ?? "family",
      status: "pending",
      sourceLabel: input.sourceLabel?.trim() || "Added manually",
      createdAt: nowIso(),
    };
    commit(set, get, { commitments: [item, ...get().commitments] });
    const famId = get().family?.id;
    if (get().remoteSyncActive && famId) {
      void remoteCreateCommitment(famId, {
        title: item.title,
        requestedBy: item.requestedBy,
        dueLabel: item.dueLabel,
        category: item.category,
        visibility: item.visibility,
      }).then((res) => {
        handleRemoteResult(set, res, () => {
          const serverId = typeof res.data?.id === "string" ? res.data.id : null;
          if (!serverId) return;
          set({
            commitments: get().commitments.map((c) => (c.id === item.id ? { ...c, id: serverId } : c)),
          });
        });
      });
    }
  },

  updateCommitment: (commitmentId, patch) => {
    const famId = get().family?.id;
    commit(set, get, {
      commitments: get().commitments.map((c) =>
        c.id === commitmentId ? { ...c, ...patch } : c,
      ),
    });
    if (get().remoteSyncActive && famId) {
      const fields: {
        title?: string;
        requestedBy?: string;
        dueLabel?: string;
        category?: CommitmentItem["category"];
      } = {};
      if (patch.title !== undefined) fields.title = patch.title;
      if (patch.dueLabel !== undefined) fields.dueLabel = patch.dueLabel;
      if (patch.category !== undefined) fields.category = patch.category;
      if (Object.keys(fields).length > 0) {
        void remoteUpdateCommitment(famId, commitmentId, fields).then((res) =>
          handleRemoteResult(set, res),
        );
      }
      if (patch.status !== undefined) {
        void remoteUpdateCommitmentStatus(famId, commitmentId, patch.status).then((res) =>
          handleRemoteResult(set, res),
        );
      }
    }
  },

  cancelCommitment: (commitmentId) => {
    const famId = get().family?.id;
    commit(set, get, {
      commitments: get().commitments.map((c) =>
        c.id === commitmentId ? { ...c, status: "cancelled" as const } : c,
      ),
    });
    if (get().remoteSyncActive && famId) {
      void remoteUpdateCommitmentStatus(famId, commitmentId, "cancelled").then((res) =>
        handleRemoteResult(set, res),
      );
    }
  },

  toggleCommitmentStatus: (commitmentId) => {
    const target = get().commitments.find((c) => c.id === commitmentId);
    const nextStatus: CommitmentItem["status"] = target?.status !== "completed" ? "completed" : "pending";
    const famId = get().family?.id;
    commit(set, get, {
      commitments: get().commitments.map((c) => {
        if (c.id !== commitmentId) return c;
        const completed = c.status !== "completed";
        return {
          ...c,
          status: completed ? "completed" : "pending",
          completedAt: completed ? nowIso() : undefined,
        };
      }),
    });
    if (get().remoteSyncActive && famId && target) {
      void remoteUpdateCommitmentStatus(famId, commitmentId, nextStatus).then((res) =>
        handleRemoteResult(set, res),
      );
    }
  },

  addCareNote: (author, text) => {
    const note: CareNoteEntry = {
      id: uid("cn"),
      author: author.trim() || "Family member",
      text: text.trim(),
      createdAt: nowIso(),
    };
    commit(set, get, { careNotes: [note, ...(get().careNotes ?? [])] });
  },

  deleteCareNote: (noteId) => {
    commit(set, get, {
      careNotes: (get().careNotes ?? []).filter((n) => n.id !== noteId),
    });
  },

  addEmergencyContact: (contact) => {
    const next: EmergencyContactEntry = { id: uid("ec"), ...contact };
    const existing = get().settings.emergencyContacts ?? [];
    commit(set, get, {
      settings: {
        ...get().settings,
        emergencyContacts: [...existing, next],
        voiceCloningEnabled: false,
      },
    });
    if (get().remoteSyncActive) {
      void remoteCreateTrustedContact({
        contactName: contact.name,
        relationLabel: contact.relation,
        phoneNumber: contact.phone,
      }).then((res) => {
        handleRemoteResult(set, res, () => {
          const serverId = typeof res.data?.id === "string" ? res.data.id : null;
          if (!serverId) return;
          set({
            settings: {
              ...get().settings,
              emergencyContacts: (get().settings.emergencyContacts ?? []).map((c) =>
                c.id === next.id ? { ...c, id: serverId } : c,
              ),
              voiceCloningEnabled: false,
            },
          });
        });
      });
    }
  },

  removeEmergencyContact: (contactId) => {
    const existing = get().settings.emergencyContacts ?? [];
    commit(set, get, {
      settings: {
        ...get().settings,
        emergencyContacts: existing.filter((c) => c.id !== contactId),
        voiceCloningEnabled: false,
      },
    });
    if (get().remoteSyncActive) {
      void remoteDeleteTrustedContact(contactId).then((res) => handleRemoteResult(set, res));
    }
  },

  deleteCommitment: (commitmentId) => {
    const famId = get().family?.id;
    commit(set, get, {
      commitments: get().commitments.filter((c) => c.id !== commitmentId),
    });
    if (get().remoteSyncActive && famId) {
      void remoteDeleteCommitment(famId, commitmentId).then((res) => handleRemoteResult(set, res));
    }
  },

  addEvent: (input) => {
    const famId = get().family?.id;
    const ev: FamilyEvent = {
      id: uid("evt"),
      familyId: famId ?? "local",
      title: input.title.trim(),
      dateLabel: input.dateLabel.trim(),
      isoDate: input.isoDate,
      category: input.category,
      visibility: input.visibility ?? "family",
      notes: input.notes?.trim() || undefined,
      createdAt: nowIso(),
    };
    commit(set, get, { events: [ev, ...get().events] });
    if (get().remoteSyncActive && famId) {
      void remoteCreateEvent(famId, {
        title: ev.title,
        eventDate: ev.isoDate,
        dateLabel: ev.dateLabel,
        category: ev.category,
        visibility: ev.visibility,
        notes: ev.notes,
      }).then((res) => {
        handleRemoteResult(set, res, () => {
          const serverId = typeof res.data?.id === "string" ? res.data.id : null;
          if (!serverId) return;
          set({
            events: get().events.map((item) => (item.id === ev.id ? { ...item, id: serverId } : item)),
          });
        });
      });
    }
  },

  deleteEvent: (eventId) => {
    const famId = get().family?.id;
    commit(set, get, {
      events: get().events.filter((e) => e.id !== eventId),
    });
    if (get().remoteSyncActive && famId) {
      void remoteDeleteEvent(famId, eventId).then((res) => handleRemoteResult(set, res));
    }
  },

  addMemory: (input) => {
    const famId = get().family?.id;
    const mem: MemoryEntry = {
      id: uid("mry"),
      familyId: famId ?? "local",
      title: input.title.trim(),
      category: input.category,
      creatorName: input.creatorName.trim() || get().settings.displayName || "You",
      originalLanguage: input.originalLanguage,
      originalText: input.originalText.trim(),
      translatedText: input.translatedText?.trim() || undefined,
      audioDataUrl: input.audioDataUrl,
      imageUrl: input.imageUrl,
      visibility: input.visibility,
      tags: input.tags,
      createdAt: nowIso(),
    };
    commit(set, get, { memories: [mem, ...get().memories] });
    if (get().remoteSyncActive && famId) {
      void remoteCreateMemory(famId, {
        title: mem.title,
        category: mem.category,
        creatorName: mem.creatorName,
        originalLanguage: mem.originalLanguage,
        originalText: mem.originalText,
        translatedText: mem.translatedText,
        visibility: mem.visibility,
        tags: mem.tags,
      }).then((res) => {
        handleRemoteResult(set, res, () => {
          const serverId = typeof res.data?.id === "string" ? res.data.id : null;
          if (!serverId) return;
          set({
            memories: get().memories.map((item) => (item.id === mem.id ? { ...item, id: serverId } : item)),
          });
          if (input.audioBlob) {
            void remoteUploadMemoryAudio(famId, serverId, input.audioBlob).then((up) => {
              if (!up.ok) {
                set({
                  remoteSyncError:
                    up.error?.message || "Memory text saved, but audio upload failed.",
                });
                return;
              }
              const signedUrl =
                typeof up.data?.signedUrl === "string" ? up.data.signedUrl : undefined;
              const assetObj =
                up.data && typeof up.data.asset === "object" && up.data.asset !== null
                  ? (up.data.asset as Record<string, unknown>)
                  : null;
              set({
                remoteSyncError: null,
                memories: get().memories.map((item) =>
                  item.id === serverId
                    ? {
                        ...item,
                        hasAudio: true,
                        audioAssetId:
                          assetObj && typeof assetObj.id === "string"
                            ? assetObj.id
                            : item.audioAssetId,
                        audioDataUrl: signedUrl ?? item.audioDataUrl,
                      }
                    : item,
                ),
              });
            });
          }
        });
      });
    }
  },

  updateMemory: (memoryId, patch) => {
    const famId = get().family?.id;
    commit(set, get, {
      memories: get().memories.map((m) => (m.id === memoryId ? { ...m, ...patch } : m)),
    });
    if (get().remoteSyncActive && famId) {
      void remoteUpdateMemory(famId, memoryId, patch).then((res) =>
        handleRemoteResult(set, res),
      );
    }
  },

  toggleMemoryFavorite: (memoryId) => {
    const target = get().memories.find((m) => m.id === memoryId);
    const nextFav = !target?.favorite;
    const famId = get().family?.id;
    commit(set, get, {
      memories: get().memories.map((m) =>
        m.id === memoryId ? { ...m, favorite: !m.favorite } : m,
      ),
    });
    if (get().remoteSyncActive && famId && target) {
      void remoteToggleMemoryFavorite(famId, memoryId, nextFav).then((res) =>
        handleRemoteResult(set, res),
      );
    }
  },

  deleteMemory: (memoryId) => {
    const famId = get().family?.id;
    commit(set, get, {
      memories: get().memories.filter((m) => m.id !== memoryId),
    });
    if (get().remoteSyncActive && famId) {
      void remoteDeleteMemory(famId, memoryId).then((res) => handleRemoteResult(set, res));
    }
  },

  addStoryProject: (input) => {
    const createdAt = nowIso();
    const state = get();
    const useRemoteDraft = state.remoteSyncActive && state.mode !== "demo";
    const cleanTranscript = input.originalTranscript.trim();
    const cleanTranslation = input.englishTranslation.trim();
    const project: StoryProject = {
      id: uid("sty"),
      familyId: state.family?.id ?? "local",
      title: input.title.trim(),
      narratorName: input.narratorName.trim() || "Family Elder",
      originalLanguage: input.originalLanguage,
      originalAudioUrl: input.originalAudioUrl,
      originalTranscript: cleanTranscript,
      englishTranslation: cleanTranslation,
      summary: cleanTranslation.slice(0, 140) || cleanTranscript.slice(0, 140),
      // Never inject fake placeholder scenes in authenticated production mode — otherwise
      // they hide the real "Generate storyboard" button until reload.
      scenes: useRemoteDraft
        ? []
        : [
            {
              id: uid("sc"),
              title: "Opening Moment",
              caption: cleanTranscript.slice(0, 160) || "Original voice moment preserved intact.",
              imageUrl: "/images/landing/storyworld-grandmother.jpg",
              aiLabelled: true,
            },
            {
              id: uid("sc"),
              title: "The Heart of the Memory",
              caption:
                cleanTranslation.slice(0, 160) ||
                "Draft illustration placeholder — awaits live image generation pipeline.",
              imageUrl: "/images/landing/storyworld-frames.jpg",
              aiLabelled: true,
            },
          ],
      consentRecorded: input.consentRecorded,
      storyboardApproved: false,
      processingStages: useRemoteDraft
        ? [
            { key: "audio_received", label: STORY_STEP_LABELS.audio_received, status: "pending" },
            {
              key: "speech_transcription",
              label: STORY_STEP_LABELS.speech_transcription,
              status: cleanTranscript ? "completed" : "pending",
            },
            {
              key: "language_translation",
              label: STORY_STEP_LABELS.language_translation,
              status: cleanTranslation ? "completed" : "awaiting_backend",
            },
            {
              key: "story_understanding",
              label: STORY_STEP_LABELS.story_understanding,
              status: "awaiting_backend",
            },
            {
              key: "scene_generation",
              label: STORY_STEP_LABELS.scene_generation,
              status: "pending",
            },
            {
              key: "narration_generation",
              label: STORY_STEP_LABELS.narration_generation,
              status: "awaiting_backend",
            },
            {
              key: "final_published",
              label: STORY_STEP_LABELS.final_published,
              status: "awaiting_backend",
            },
          ]
        : [
            { key: "audio_received", label: "Audio received", status: input.originalAudioUrl ? "completed" : "awaiting_backend" },
            { key: "speech_transcription", label: "Speech transcription (Saaras)", status: cleanTranscript ? "completed" : "awaiting_backend" },
            { key: "language_translation", label: "Language translation (Mayura)", status: cleanTranslation ? "completed" : "awaiting_backend" },
            { key: "story_understanding", label: "Story understanding (Sarvam 105B)", status: "awaiting_backend" },
            { key: "scene_generation", label: "Scene generation", status: "awaiting_backend" },
            { key: "narration_generation", label: "Narration generation (Bulbul)", status: "awaiting_backend" },
            { key: "final_published", label: "Final story published", status: "pending" },
          ],
      visibility: input.visibility,
      createdAt,
    };
    commit(set, get, { stories: [project, ...state.stories] });
    const famId = state.family?.id;
    if (useRemoteDraft && famId && input.consentRecorded) {
      void remoteCreateStory(famId, {
        title: project.title,
        narratorName: project.narratorName,
        originalLanguage: project.originalLanguage,
        originalTranscript: project.originalTranscript,
        englishTranslation: project.englishTranslation,
        visibility: project.visibility,
      }).then((res) => {
        if (!res.ok || !res.data) {
          set({
            stories: get().stories.filter((st) => st.id !== project.id),
            remoteSyncError: res.error?.message || "Could not create story on server.",
          });
          return;
        }
        const reconciled = mapStory(res.data);
        set({
          remoteSyncError: null,
          stories: get().stories.map((st) => (st.id === project.id ? reconciled : st)),
        });
      });
    }
    return project;
  },

  createStoryProjectRemote: async (input) => {
    const state = get();
    const famId = state.family?.id;
    if (!state.remoteSyncActive || state.mode === "demo" || !famId) {
      const localStory = state.addStoryProject(input);
      return { ok: true, story: localStory };
    }
    if (!input.consentRecorded) {
      return { ok: false, error: "Explicit narrator consent is required." };
    }
    const cleanTranscript = input.originalTranscript.trim();
    const cleanTranslation = input.englishTranslation.trim();
    const res = await remoteCreateStory(famId, {
      title: input.title.trim(),
      narratorName: input.narratorName.trim() || "Family Elder",
      originalLanguage: input.originalLanguage,
      originalTranscript: cleanTranscript,
      englishTranslation: cleanTranslation,
      visibility: input.visibility,
    });
    if (!res.ok || !res.data) {
      const msg = res.error?.message || "Could not save story draft to backend.";
      set({ remoteSyncError: msg });
      return { ok: false, error: msg };
    }
    const reconciled = mapStory(res.data);
    set({
      remoteSyncError: null,
      stories: [reconciled, ...get().stories.filter((st) => st.id !== reconciled.id)],
    });
    return { ok: true, story: reconciled };
  },

  reconcileStory: (storyId, patch) => {
    set({
      stories: get().stories.map((st) => (st.id === storyId ? { ...st, ...patch } : st)),
    });
  },

  updateStoryProcessingStep: (storyId, updatedStep) => {
    set({
      stories: get().stories.map((st) => {
        if (st.id !== storyId) return st;
        const existing = st.processingStages ?? [];
        const hasMatch = existing.some((s) => s.key === updatedStep.key);
        const nextStages = hasMatch
          ? existing.map((s) => (s.key === updatedStep.key ? { ...s, ...updatedStep } : s))
          : [...existing, updatedStep];
        return { ...st, processingStages: nextStages };
      }),
    });
  },

  approveStoryboard: (storyId) => {
    const famId = get().family?.id;
    commit(set, get, {
      stories: get().stories.map((st) =>
        st.id === storyId ? { ...st, storyboardApproved: true } : st,
      ),
    });
    if (get().remoteSyncActive && famId) {
      void remoteApproveStoryboard(famId, storyId).then((res) => handleRemoteResult(set, res));
    }
  },

  deleteStoryProject: (storyId) => {
    const famId = get().family?.id;
    commit(set, get, {
      stories: get().stories.filter((st) => st.id !== storyId),
    });
    if (get().remoteSyncActive && famId) {
      void remoteDeleteStory(famId, storyId).then((res) => handleRemoteResult(set, res));
    }
  },

  runScamCheck: (submittedText, imagePreviewName, submittedUrl, meta) => {
    const safePreview = submittedText.replace(/\b\d{4,}\b/g, "[REDACTED]");
    const combined = [safePreview, submittedUrl].filter(Boolean).join(" ").trim();
    const result = analyzeSuspiciousContent(combined, imagePreviewName);
    const record: ScamCheckRecord = {
      id: uid("scm"),
      ...result,
      submittedText: safePreview,
      submittedUrl: submittedUrl?.trim() || undefined,
      sender: meta?.sender?.trim() || undefined,
      channel: meta?.channel ?? "unknown",
      createdAt: nowIso(),
    };
    commit(set, get, { scamChecks: [record, ...get().scamChecks] });
    if (get().remoteSyncActive) {
      void remoteAnalyzeSafety({
        text: submittedText,
        url: submittedUrl,
        sender: meta?.sender?.trim() || undefined,
        channel: meta?.channel ?? "unknown",
        language: get().settings.preferredLanguage,
      }).then((res) => {
        handleRemoteResult(set, res, () => {
          const serverId = typeof res.data?.id === "string" ? res.data.id : null;
          const serverConf = typeof res.data?.confidence === "number" ? res.data.confidence : undefined;
          const serverRisk = res.data?.riskCategory;
          const serverSrc = res.data?.analysisSource;
          const serverExplanation =
            typeof res.data?.explanation === "string" ? res.data.explanation : undefined;
          const serverIndicators = Array.isArray(res.data?.indicators)
            ? res.data.indicators.filter((x): x is string => typeof x === "string")
            : undefined;
          const serverSteps = Array.isArray(res.data?.safeNextSteps)
            ? res.data.safeNextSteps.filter((x): x is string => typeof x === "string")
            : undefined;
          const mappedRisk =
            serverRisk === "high_risk"
              ? "high"
              : serverRisk === "needs_attention"
                ? "caution"
                : serverRisk === "low_risk"
                  ? "low"
                  : record.riskLevel;
          set({
            scamChecks: get().scamChecks.map((sc) =>
              sc.id === record.id
                ? {
                    ...sc,
                    id: serverId ?? sc.id,
                    riskLevel: mappedRisk,
                    confidence: serverConf ?? sc.confidence,
                    analysisSource: serverSrc === "sarvam-105b" ? "sarvam-105b" : sc.analysisSource,
                    explanation: serverExplanation ?? sc.explanation,
                    indicators: serverIndicators ?? sc.indicators,
                    safeNextSteps: serverSteps ?? sc.safeNextSteps,
                  }
                : sc,
            ),
          });
        });
      });
    }
    return record;
  },

  shareScamCheck: (checkId, memberName) => {
    const synced = get().remoteSyncActive && get().mode !== "demo";
    commit(set, get, {
      scamChecks: get().scamChecks.map((sc) =>
        sc.id === checkId ? { ...sc, sharedWithMemberName: memberName } : sc,
      ),
      notifications: [
        {
          id: uid("ntf"),
          title: synced
            ? `Shared safety warning with ${memberName}`
            : `Marked scam check to share with ${memberName}`,
          detail: synced
            ? "Minimized summary shared privately inside your family circle (no OTPs or raw numbers)."
            : "Recorded locally in this browser workspace.",
          href: "/app/safety",
          read: false,
          createdAt: nowIso(),
        },
        ...get().notifications,
      ],
    });
  },

  deleteScamCheck: (checkId) => {
    commit(set, get, {
      scamChecks: get().scamChecks.filter((sc) => sc.id !== checkId),
    });
    if (get().remoteSyncActive) {
      void remoteDeleteSafety(checkId).then((res) => handleRemoteResult(set, res));
    }
  },

  addDocument: (input) => {
    const insights = extractDocumentInsights(
      input.fileName,
      input.fileType,
      input.fileSizeBytes,
      input.rawText,
      input.visibility,
    );
    const doc: DocumentRecord = {
      id: uid("doc"),
      ...insights,
      summaryLanguage: input.summaryLanguage ?? "en-IN",
      createdAt: nowIso(),
    };
    commit(set, get, { documents: [doc, ...get().documents] });
    return doc;
  },

  deleteDocument: (docId) => {
    commit(set, get, {
      documents: get().documents.filter((d) => d.id !== docId),
    });
    if (get().remoteSyncActive) {
      void remoteDeleteDocument(docId).then((res) => handleRemoteResult(set, res));
    }
  },

  markNotificationRead: (id) => {
    commit(set, get, {
      notifications: get().notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    });
    if (get().remoteSyncActive) {
      void remoteMarkNotificationRead(id).then((res) => handleRemoteResult(set, res));
    }
  },

  markAllNotificationsRead: () => {
    commit(set, get, {
      notifications: get().notifications.map((n) => ({ ...n, read: true })),
    });
    if (get().remoteSyncActive) {
      void remoteMarkAllNotificationsRead().then((res) => handleRemoteResult(set, res));
    }
  },

  appendConversationMessage: (msg) => {
    const next: ConversationMessage = {
      id: uid("chat"),
      ...msg,
      timestamp: nowIso(),
    };
    commit(set, get, {
      conversation: [...get().conversation.slice(-49), next],
    });
  },

  clearConversation: () => {
    commit(set, get, { conversation: [] });
  },

  updateSettings: (patch) => {
    const nextSettings: PortalUserSettings = {
      ...get().settings,
      ...patch,
      // Hard safety invariant: voice cloning stays OFF
      voiceCloningEnabled: false,
    };
    commit(set, get, { settings: nextSettings });
    if (get().remoteSyncActive) {
      void remoteUpdateProfile({
        displayName: nextSettings.displayName || undefined,
        preferredLanguage: nextSettings.preferredLanguage,
        timeZone: nextSettings.timeZone,
        theme: nextSettings.theme,
        accessibility: {
          largeText: nextSettings.largeTextMode,
          simplifiedMode: nextSettings.simplifiedElderMode,
          reducedMotion: Boolean(nextSettings.reducedMotionPref),
          highContrast: Boolean(nextSettings.highContrastMode),
        },
      }).then((res) => handleRemoteResult(set, res));
    }
  },
}));
