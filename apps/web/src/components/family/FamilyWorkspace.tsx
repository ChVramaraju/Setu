"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import {
  Check,
  Copy,
  Link2,
  Mic,
  Send,
  Shield,
  Sparkles,
  Square,
  Trash2,
  UserPlus,
  Volume2,
  XCircle,
} from "lucide-react";
import type { SupportedLocale } from "@setu/shared-types";
import { getLocaleOption, SETU_LOCALES } from "@/lib/portal/languages";
import type {
  FamilyMember,
  FamilyRole,
  FamilySpace,
  RelationshipType,
} from "@/lib/portal/types";
import { usePortalContext } from "@/components/portal/PortalContext";
import { FamilyConstellation } from "@/components/family/FamilyConstellation";
import { usePortalStore } from "@/stores/portal-store";

const RELATIONSHIPS: RelationshipType[] = [
  "Grandfather",
  "Grandmother",
  "Father",
  "Mother",
  "Son",
  "Daughter",
  "Brother",
  "Sister",
  "Spouse",
  "Grandchild",
  "Relative",
  "Custom",
];

const ROLES: { value: FamilyRole; label: string }[] = [
  { value: "admin", label: "Admin" },
  { value: "adult", label: "Adult" },
  { value: "guardian", label: "Guardian" },
  { value: "caregiver", label: "Caregiver" },
  { value: "trusted", label: "Trusted member" },
  { value: "child", label: "Child" },
];

const SYMBOLS: { value: FamilySpace["symbol"]; label: string }[] = [
  { value: "bridge", label: "Bridge" },
  { value: "tree", label: "Tree" },
  { value: "lamp", label: "Lamp" },
  { value: "lotus", label: "Lotus" },
];

export function FamilyWorkspace() {
  const { demoMode, basePath, showToast } = usePortalContext();
  const family = usePortalStore((s) => s.family);
  const members = usePortalStore((s) => s.members);
  const memories = usePortalStore((s) => s.memories);
  const invitations = usePortalStore((s) => s.invitations);
  const messages = usePortalStore((s) => s.messages);
  const settings = usePortalStore((s) => s.settings);
  const createFamily = usePortalStore((s) => s.createFamily);
  const loadSampleFamilyPreview = usePortalStore((s) => s.loadSampleFamilyPreview);
  const addMemberDirect = usePortalStore((s) => s.addMemberDirect);
  const updateMember = usePortalStore((s) => s.updateMember);
  const removeMember = usePortalStore((s) => s.removeMember);
  const createInvitation = usePortalStore((s) => s.createInvitation);
  const revokeInvitation = usePortalStore((s) => s.revokeInvitation);
  const resendInvitation = usePortalStore((s) => s.resendInvitation);
  const respondToInvitation = usePortalStore((s) => s.respondToInvitation);
  const addMessage = usePortalStore((s) => s.addMessage);
  const markMessageHeard = usePortalStore((s) => s.markMessageHeard);

  const [newFamilyName, setNewFamilyName] = useState("");
  const [newFamilySymbol, setNewFamilySymbol] = useState<FamilySpace["symbol"]>("bridge");
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);

  // Invite form state
  const [invName, setInvName] = useState("");
  const [invEmail, setInvEmail] = useState("");
  const [invRel, setInvRel] = useState<RelationshipType>("Mother");
  const [invRole, setInvRole] = useState<FamilyRole>("adult");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [simulatedInviteBanner, setSimulatedInviteBanner] = useState<string | null>(null);

  // Direct add member state
  const [memName, setMemName] = useState("");
  const [memRel, setMemRel] = useState<RelationshipType>("Grandmother");
  const [memRole, setMemRole] = useState<FamilyRole>("adult");
  const [memLang, setMemLang] = useState<SupportedLocale>("te-IN");

  // Family Connect composer
  const [msgText, setMsgText] = useState("");
  const [msgTranslation, setMsgTranslation] = useState("");
  const [msgLang, setMsgLang] = useState<SupportedLocale>(settings.preferredLanguage);
  const [msgKind, setMsgKind] = useState<"text" | "announcement">("text");
  const [isRecording, setIsRecording] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const selectedMember: FamilyMember | null =
    members.find((m) => m.id === selectedMemberId) ?? members[0] ?? null;

  const handleCreateFamily = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFamilyName.trim()) return;
    createFamily(newFamilyName, newFamilySymbol);
    setNewFamilyName("");
  };

  const handleCreateInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invName.trim() || !invEmail.trim()) return;
    createInvitation({
      recipientName: invName,
      recipientEmail: invEmail,
      relationship: invRel,
      role: invRole,
      expiresInDays: 7,
    });
    setSimulatedInviteBanner(
      demoMode
        ? `Simulated invitation created for ${invName} (${invEmail}). No real email or SMS was sent.`
        : null,
    );
    setInvName("");
    setInvEmail("");
    setShowInviteForm(false);
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memName.trim()) return;
    addMemberDirect({
      name: memName,
      relationship: memRel,
      role: memRole,
      preferredLanguage: memLang,
    });
    setMemName("");
    setShowAddMember(false);
  };

  const handleCopyInvite = async (token: string, id: string) => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${basePath}/invite/${token}`
        : `${basePath}/invite/${token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Fallback ignored gracefully
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    addMessage({
      senderName: settings.displayName || "You",
      kind: msgKind,
      originalLanguage: msgLang,
      content: msgText,
      translatedContent: msgTranslation || undefined,
    });
    setMsgText("");
    setMsgTranslation("");
  };

  const toggleVoiceNote = async () => {
    setRecordError(null);
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setRecordError("Audio recording is unavailable in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = typeof reader.result === "string" ? reader.result : undefined;
          addMessage({
            senderName: settings.displayName || "You",
            kind: "voice",
            originalLanguage: msgLang,
            content: msgText.trim() || "Voice note recorded in browser",
            translatedContent: msgTranslation.trim() || undefined,
            audioDataUrl: dataUrl,
          });
          setMsgText("");
          setMsgTranslation("");
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setIsRecording(true);
    } catch {
      setRecordError("Microphone permission declined. You can still send a written note.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
            Family Circle &amp; Connect
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[clamp(2rem,3.4vw,2.8rem)] font-medium text-[#F3E7D4]">
            {family ? family.name : "Create your Family Circle"}
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-[#F3E7D4]/70">
            Manage generations, roles, expiring invitations, and multilingual voice or text notes
            in one private circle.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setShowAddMember((v) => !v)}
            className="landing-cta-outline min-h-10 px-4 text-xs"
          >
            <UserPlus className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />
            <span>Add member</span>
          </button>
          <button
            type="button"
            onClick={() => setShowInviteForm((v) => !v)}
            className="landing-cta-gold min-h-10 px-4 text-xs"
          >
            <Link2 className="h-4 w-4" aria-hidden="true" />
            <span>Invite by link</span>
          </button>
        </div>
      </div>

      {/* Empty Family Setup Card */}
      {!family && (
        <section className="portal-surface-elevated rounded-3xl p-6 sm:p-8">
          <form onSubmit={handleCreateFamily} className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_200px_auto] md:items-end">
            <div>
              <label htmlFor="family-space-name" className="text-xs font-medium text-[#F4D69A]">
                Family name
              </label>
              <input
                id="family-space-name"
                type="text"
                value={newFamilyName}
                onChange={(e) => setNewFamilyName(e.target.value)}
                placeholder="e.g., The Rao Family"
                className="portal-input mt-1.5"
                required
              />
            </div>
            <div>
              <label htmlFor="family-space-symbol" className="text-xs font-medium text-[#F4D69A]">
                Symbol
              </label>
              <select
                id="family-space-symbol"
                value={newFamilySymbol}
                onChange={(e) => setNewFamilySymbol(e.target.value as FamilySpace["symbol"])}
                className="portal-input mt-1.5"
              >
                {SYMBOLS.map((s) => (
                  <option key={s.value} value={s.value} className="bg-[#081522]">
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" className="landing-cta-gold min-h-11 px-5 text-xs">
              Create family
            </button>
          </form>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-[#F3E7D4]/62">
            <span>Just exploring the interface?</span>
            <button
              type="button"
              onClick={loadSampleFamilyPreview}
              className="inline-flex items-center gap-1.5 font-medium text-[#F4D69A] hover:underline"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Try sample local family (not synced)
            </button>
          </div>
        </section>
      )}

      {/* Optional Add Member / Invite Forms */}
      {showAddMember && (
        <form onSubmit={handleAddMember} className="portal-surface rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#F4D69A]">Add a family member directly (local)</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              value={memName}
              onChange={(e) => setMemName(e.target.value)}
              placeholder="Full name"
              className="portal-input"
              required
            />
            <select
              value={memRel}
              onChange={(e) => setMemRel(e.target.value as RelationshipType)}
              className="portal-input"
            >
              {RELATIONSHIPS.map((r) => (
                <option key={r} value={r} className="bg-[#081522]">{r}</option>
              ))}
            </select>
            <select
              value={memRole}
              onChange={(e) => setMemRole(e.target.value as FamilyRole)}
              className="portal-input"
            >
              {ROLES.map((r) => (
                <option key={r.value} value={r.value} className="bg-[#081522]">{r.label}</option>
              ))}
            </select>
            <select
              value={memLang}
              onChange={(e) => setMemLang(e.target.value as SupportedLocale)}
              className="portal-input"
            >
              {SETU_LOCALES.map((loc) => (
                <option key={loc.code} value={loc.code} className="bg-[#081522]">
                  {loc.nativeLabel} ({loc.shortTag})
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="landing-cta-gold min-h-10 px-5 text-xs">Save member</button>
            <button type="button" onClick={() => setShowAddMember(false)} className="landing-cta-outline min-h-10 px-4 text-xs">Cancel</button>
          </div>
        </form>
      )}

      {simulatedInviteBanner && (
        <div className="rounded-2xl border border-[#F4D69A]/45 bg-[#D6A45F]/14 px-4 py-3 text-xs text-[#FFF6DB]">
          <strong className="text-[#F4D69A]">Simulated demo action:</strong> {simulatedInviteBanner}
        </div>
      )}

      {showInviteForm && (
        <form onSubmit={handleCreateInvite} className="portal-surface rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#F4D69A]">Create expiring invitation link</h2>
            <p className="mt-1 text-xs text-[#F3E7D4]/62">
              Recipients must explicitly accept the link — Setu never auto-adds relatives silently.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              value={invName}
              onChange={(e) => setInvName(e.target.value)}
              placeholder="Recipient name"
              className="portal-input"
              required
            />
            <input
              type="email"
              value={invEmail}
              onChange={(e) => setInvEmail(e.target.value)}
              placeholder="recipient@example.com"
              className="portal-input"
              required
            />
            <select
              value={invRel}
              onChange={(e) => setInvRel(e.target.value as RelationshipType)}
              className="portal-input"
            >
              {RELATIONSHIPS.map((r) => (
                <option key={r} value={r} className="bg-[#081522]">{r}</option>
              ))}
            </select>
            <select
              value={invRole}
              onChange={(e) => setInvRole(e.target.value as FamilyRole)}
              className="portal-input"
            >
              {ROLES.map((r) => (
                <option key={r.value} value={r.value} className="bg-[#081522]">{r.label}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="landing-cta-gold min-h-10 px-5 text-xs">Generate 7-day link</button>
            <button type="button" onClick={() => setShowInviteForm(false)} className="landing-cta-outline min-h-10 px-4 text-xs">Cancel</button>
          </div>
        </form>
      )}

      {/* Next-Level Generational Family Constellation + Selected Member Drawer */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.28fr)_minmax(0,0.72fr)]">
        <FamilyConstellation
          members={members}
          selectedMemberId={selectedMember?.id ?? null}
          sharedMemoriesCount={memories.length}
          pendingInvitesCount={invitations.filter((i) => i.status === "pending").length}
          recentActivityCount={messages.length}
          onSelectMember={setSelectedMemberId}
        />

        {/* Selected Member Permissions Panel */}
        <div className="portal-surface rounded-3xl p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#F4D69A]">
            <Shield className="h-4 w-4" aria-hidden="true" />
            <span>Member profile &amp; privacy</span>
          </div>

          {!selectedMember ? (
            <p className="mt-6 text-xs text-[#F3E7D4]/60">
              Select a member inside the Family Circle to manage role, language, and sharing
              permissions.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  {selectedMember.photoUrl && (
                    <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border border-[#F4D69A]/55">
                      <Image
                        src={selectedMember.photoUrl}
                        alt={selectedMember.name}
                        fill
                        sizes="64px"
                        className="object-cover object-top"
                      />
                    </span>
                  )}
                  <div>
                    <h3 className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
                      {selectedMember.name}
                    </h3>
                    <p className="text-xs text-[#F4D69A]/82">
                      {selectedMember.customRelationship || selectedMember.relationship} ·{" "}
                      {getLocaleOption(selectedMember.preferredLanguage).nativeLabel}
                    </p>
                  </div>
                </div>
                {!selectedMember.isCurrentUser && (
                  <button
                    type="button"
                    onClick={() => removeMember(selectedMember.id)}
                    aria-label={`Remove ${selectedMember.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C87958]/35 text-[#C87958] hover:bg-[#C87958]/16"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {selectedMember.bio && (
                <p className="rounded-xl border border-[#D6A45F]/14 bg-[#081522]/45 px-3 py-2 text-xs leading-relaxed text-[#F3E7D4]/76">
                  {selectedMember.bio}
                </p>
              )}

              <label htmlFor="member-contact-pref" className="block text-[0.7rem] text-[#F3E7D4]/68">
                Preferred way to connect
                <select
                  id="member-contact-pref"
                  name="memberContactPref"
                  value={selectedMember.contactPreference ?? "voice-note"}
                  onChange={(e) =>
                    updateMember(selectedMember.id, {
                      contactPreference: e.target.value as "voice-note" | "phone-call" | "text" | "in-person",
                    })
                  }
                  className="portal-input mt-1 py-1.5 text-xs"
                >
                  <option value="voice-note" className="bg-[#081522]">Voice notes</option>
                  <option value="phone-call" className="bg-[#081522]">Phone call</option>
                  <option value="text" className="bg-[#081522]">Text message</option>
                  <option value="in-person" className="bg-[#081522]">In-person visits</option>
                </select>
              </label>

              {(() => {
                const firstWord = selectedMember.name.replace(/\s*\([^)]*\)/g, "").trim().split(" ")[0]?.toLowerCase();
                const linkedMemories = memories.filter(
                  (mem) => firstWord && mem.creatorName.toLowerCase().includes(firstWord),
                );
                if (linkedMemories.length === 0) return null;
                return (
                  <div className="rounded-xl border border-[#D6A45F]/14 bg-[#081522]/40 px-3 py-2.5 text-xs">
                    <p className="text-[0.68rem] font-medium text-[#F4D69A]">
                      Shared memories ({linkedMemories.length})
                    </p>
                    <ul className="mt-1 space-y-1 text-[0.7rem] text-[#F3E7D4]/76">
                      {linkedMemories.slice(0, 2).map((mem) => (
                        <li key={mem.id} className="truncate">• {mem.title}</li>
                      ))}
                    </ul>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3">
                <label htmlFor="member-role-select" className="text-[0.7rem] text-[#F3E7D4]/68">
                  Role
                  <select
                    id="member-role-select"
                    name="memberRole"
                    value={selectedMember.role}
                    onChange={(e) =>
                      updateMember(selectedMember.id, { role: e.target.value as FamilyRole })
                    }
                    className="portal-input mt-1 py-1.5 text-xs"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value} className="bg-[#081522]">
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label htmlFor="member-lang-select" className="text-[0.7rem] text-[#F3E7D4]/68">
                  Preferred language
                  <select
                    id="member-lang-select"
                    name="memberLanguage"
                    value={selectedMember.preferredLanguage}
                    onChange={(e) =>
                      updateMember(selectedMember.id, {
                        preferredLanguage: e.target.value as SupportedLocale,
                      })
                    }
                    className="portal-input mt-1 py-1.5 text-xs"
                  >
                    {SETU_LOCALES.map((loc) => (
                      <option key={loc.code} value={loc.code} className="bg-[#081522]">
                        {loc.nativeLabel}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2 border-t border-[#D6A45F]/14 pt-3 text-xs">
                {[
                  { key: "shareMemories", label: "Can view shared family memories" },
                  { key: "shareBriefings", label: "Include context in Pre-Call Briefings" },
                  { key: "shareSafetyAlerts", label: "Trusted contact for Scam Shield shares" },
                ].map((toggle) => {
                  const k = toggle.key as "shareMemories" | "shareBriefings" | "shareSafetyAlerts";
                  return (
                    <label key={k} className="flex items-center justify-between gap-3 cursor-pointer">
                      <span className="text-[#F3E7D4]/80">{toggle.label}</span>
                      <input
                        type="checkbox"
                        checked={selectedMember[k]}
                        onChange={(e) => updateMember(selectedMember.id, { [k]: e.target.checked })}
                        className="h-4 w-4 accent-[#D6A45F]"
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Invitations Table */}
      {invitations.length > 0 && (
        <section className="portal-surface rounded-2xl p-5">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
            Pending &amp; recent invitations
          </h2>
          <ul className="mt-3 space-y-2.5">
            {invitations.map((inv) => (
              <li
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D6A45F]/16 bg-[#081522]/55 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-medium text-[#F3E7D4]">
                    {inv.recipientName}{" "}
                    <span className="text-[#F3E7D4]/52">({inv.recipientEmail})</span>
                  </p>
                  <p className="mt-0.5 text-[0.7rem] text-[#F4D69A]/78">
                    {inv.relationship} · {inv.role} · Status: {inv.status}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {inv.status === "pending" && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleCopyInvite(inv.token, inv.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#D6A45F]/34 px-3 py-1.5 text-[#F4D69A] hover:border-[#F4D69A]"
                      >
                        {copiedId === inv.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedId === inv.id ? "Copied" : "Copy link"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resendInvitation(inv.id);
                          showToast(
                            demoMode
                              ? `Simulated resend for ${inv.recipientName} (no email sent).`
                              : `Invitation link refreshed locally for ${inv.recipientName}.`,
                            "info",
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#D6A45F]/28 px-3 py-1.5 text-[#F3E7D4]/80 hover:border-[#F4D69A]"
                      >
                        Resend
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          respondToInvitation(inv.id, "rejected");
                          showToast(`Marked ${inv.recipientName}'s invitation as rejected.`, "info");
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#D6A45F]/24 px-3 py-1.5 text-[#F3E7D4]/70 hover:border-[#C87958]"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => revokeInvitation(inv.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#C87958]/40 px-3 py-1.5 text-[#C87958] hover:bg-[#C87958]/16"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    </>
                  )}
                  {inv.status !== "pending" && inv.status !== "accepted" && (
                    <button
                      type="button"
                      onClick={() => {
                        resendInvitation(inv.id);
                        showToast(`Reopened local invitation for ${inv.recipientName}.`, "info");
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#D6A45F]/32 px-3 py-1.5 text-[#F4D69A] hover:border-[#F4D69A]"
                    >
                      Re-invite
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Family Connect — Voice & Text Notes */}
      <section className="portal-surface rounded-3xl p-5 sm:p-6">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
          Family Connect
        </h2>
        <p className="mt-1 text-xs text-[#F3E7D4]/64">
          Send text, announcements, or real browser voice notes. Original language stays intact
          alongside optional translations — no fake read receipts.
        </p>

        <form onSubmit={handleSendText} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_220px_160px]">
            <input
              id="connect-message-text"
              name="connectMessage"
              type="text"
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder="Write a warm note or caption for your voice message..."
              className="portal-input"
            />
            <select
              id="connect-message-lang"
              name="connectLanguage"
              aria-label="Message language"
              value={msgLang}
              onChange={(e) => setMsgLang(e.target.value as SupportedLocale)}
              className="portal-input"
            >
              {SETU_LOCALES.map((loc) => (
                <option key={loc.code} value={loc.code} className="bg-[#081522]">
                  {loc.nativeLabel}
                </option>
              ))}
            </select>
            <select
              id="connect-message-kind"
              name="connectKind"
              aria-label="Message type"
              value={msgKind}
              onChange={(e) => setMsgKind(e.target.value as "text" | "announcement")}
              className="portal-input"
            >
              <option value="text" className="bg-[#081522]">Family note</option>
              <option value="announcement" className="bg-[#081522]">Announcement</option>
            </select>
          </div>
          <input
            id="connect-message-translation"
            name="connectTranslation"
            type="text"
            value={msgTranslation}
            onChange={(e) => setMsgTranslation(e.target.value)}
            placeholder="Optional translation in another language (live Mayura auto-translate awaits API key)"
            className="portal-input text-xs"
          />
          {recordError && <p className="text-xs text-[#C87958]">{recordError}</p>}
          <div className="flex flex-wrap gap-2.5">
            <button type="submit" disabled={!msgText.trim()} className="landing-cta-gold min-h-10 px-5 text-xs disabled:opacity-40">
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Send note</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleVoiceNote()}
              className={`min-h-10 inline-flex items-center gap-2 rounded-full border px-4 text-xs font-medium transition ${
                isRecording
                  ? "border-[#C87958] bg-[#C87958]/24 text-[#FFF6DB]"
                  : "border-[#D6A45F]/38 bg-[#081522]/70 text-[#F4D69A] hover:border-[#F4D69A]"
              }`}
            >
              {isRecording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{isRecording ? "Stop & save voice note" : "Record voice note"}</span>
            </button>
          </div>
        </form>

        <div className="mt-5 space-y-3">
          {messages.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D6A45F]/22 bg-[#081522]/40 px-4 py-5 text-center text-xs text-[#F3E7D4]/58">
              No messages yet. Record a short greeting or post an announcement above.
            </p>
          ) : (
            messages.map((m) => (
              <article
                key={m.id}
                className="rounded-2xl border border-[#D6A45F]/16 bg-[#081522]/56 px-4 py-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#F4D69A]">{m.senderName}</span>
                    <span className="rounded-full border border-[#D6A45F]/24 px-2 py-0.5 text-[0.66rem] uppercase text-[#F3E7D4]/68">
                      {m.kind} · {getLocaleOption(m.originalLanguage).shortTag}
                    </span>
                  </div>
                  {m.kind === "voice" && !m.heard && (
                    <button
                      type="button"
                      onClick={() => markMessageHeard(m.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#D6A45F]/18 px-2.5 py-0.5 text-[0.68rem] text-[#F4D69A] hover:bg-[#D6A45F]/30"
                    >
                      <Volume2 className="h-3 w-3" />
                      Mark heard
                    </button>
                  )}
                </div>
                <p className="mt-2 text-sm text-[#F3E7D4]">{m.content}</p>
                {m.translatedContent && (
                  <p className="mt-1.5 border-l-2 border-[#D6A45F]/45 pl-3 text-xs italic text-[#F3E7D4]/72">
                    {m.translatedContent}
                  </p>
                )}
                {m.audioDataUrl && (
                  <audio controls src={m.audioDataUrl} className="mt-3 h-9 w-full max-w-sm" />
                )}
              </article>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
