"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Download,
  Lock,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserRound,
} from "lucide-react";
import type { SupportedLocale } from "@setu/shared-types";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { usePortalContext } from "@/components/portal/PortalContext";
import { ConfirmDialog } from "@/components/portal/ui/ConfirmDialog";
import { IntegrationBadge } from "@/components/portal/ui/States";
import { SETU_LOCALES } from "@/lib/portal/languages";
import type { ConsentPreferences } from "@/lib/portal/types";
import {
  remoteRequestAccountDeletion,
  remoteRequestDataExport,
  remoteUpdateConsent,
} from "@/services/portal-sync";
import { usePortalStore } from "@/stores/portal-store";

type SettingsTab = "account" | "privacy" | "accessibility";

const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Singapore",
];

export function YouWorkspace() {
  const { auth, demoMode, showToast } = usePortalContext();
  const family = usePortalStore((s) => s.family);
  const members = usePortalStore((s) => s.members);
  const memories = usePortalStore((s) => s.memories);
  const stories = usePortalStore((s) => s.stories);
  const documents = usePortalStore((s) => s.documents);
  const settings = usePortalStore((s) => s.settings);
  const remoteSyncActive = usePortalStore((s) => s.remoteSyncActive);
  const updateSettings = usePortalStore((s) => s.updateSettings);
  const exportSnapshotJson = usePortalStore((s) => s.exportSnapshotJson);
  const restoreDemoData = usePortalStore((s) => s.restoreDemoData);
  const resetWorkspace = usePortalStore((s) => s.resetWorkspace);

  const [tab, setTab] = useState<SettingsTab>("account");
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [deletionRequestInfo, setDeletionRequestInfo] = useState<{
    id?: string;
    status: string;
    message: string;
  } | null>(null);
  const [exportRequestInfo, setExportRequestInfo] = useState<string | null>(null);
  const [submittingDeletion, setSubmittingDeletion] = useState(false);

  const consents: ConsentPreferences = settings.consents ?? {
    voice_processing: true,
    ai_assisted_features: true,
    family_info_sharing: true,
    notifications: true,
    whatsapp_notifications: false,
    voice_calling: false,
  };

  const toggleConsent = (key: "voice_processing" | "ai_assisted_features" | "family_info_sharing" | "notifications") => {
    const nextValue = !consents[key];
    updateSettings({
      consents: {
        ...consents,
        [key]: nextValue,
        whatsapp_notifications: false,
        voice_calling: false,
      },
    });
    if (remoteSyncActive) {
      void remoteUpdateConsent(key, nextValue).then((res) => {
        if (!res.ok) {
          showToast(res.error?.message || "Could not update consent record.", "caution");
          return;
        }
        showToast("Consent preference saved to Supabase.");
      });
    } else {
      showToast("Consent preference saved locally.");
    }
  };

  const handleExport = async () => {
    const json = exportSnapshotJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = demoMode ? "setu-demo-export.json" : "setu-workspace-export.json";
    a.click();
    URL.revokeObjectURL(url);
    if (!demoMode && remoteSyncActive) {
      const res = await remoteRequestDataExport();
      if (res.ok && res.data?.id) {
        setExportRequestInfo(
          `Server export request logged (status: ${String(res.data.status ?? "queued")}, ID: ${String(res.data.id).slice(0, 8)}…). Snapshot downloaded locally.`,
        );
        showToast("Downloaded JSON snapshot & logged export request in Supabase.");
        return;
      }
    }
    showToast("Exported your JSON snapshot.");
  };

  const handleConfirmDeletion = async () => {
    if (!demoMode && remoteSyncActive) {
      setSubmittingDeletion(true);
      const res = await remoteRequestAccountDeletion("account");
      setSubmittingDeletion(false);
      setConfirmDeleteAccount(false);
      if (!res.ok) {
        showToast(res.error?.message || "Could not submit account deletion request.", "caution");
        return;
      }
      const rid = typeof res.data?.id === "string" ? res.data.id.slice(0, 8) : undefined;
      setDeletionRequestInfo({
        id: rid,
        status: String(res.data?.status ?? "requested"),
        message: "Deletion request saved to Supabase. Manual review completes removal; no data has been erased yet.",
      });
      showToast("Account deletion request submitted.", "caution");
      return;
    }
    setDeletionRequestInfo({
      status: "local_only",
      message: "Sign in with a connected account to submit a server-side deletion request.",
    });
    setConfirmDeleteAccount(false);
    showToast("Marked locally (no connected account).", "caution");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
          Account, Privacy &amp; Accessibility
        </p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-[clamp(2rem,3.4vw,2.8rem)] font-medium text-[#F3E7D4]">
          You &amp; Your Preferences
        </h1>
        <p className="mt-1.5 text-sm text-[#F3E7D4]/70">
          Manage profile, language, theme, explicit consent purposes, accessibility, and data
          ownership across Setu.
        </p>
      </div>

      {/* Accessible Tablist */}
      <div role="tablist" aria-label="Settings sections" className="flex gap-2 overflow-x-auto border-b border-[#D6A45F]/20 pb-px">
        {[
          { key: "account", label: "Account & Theme" },
          { key: "privacy", label: "Privacy & Consent" },
          { key: "accessibility", label: "Accessibility" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key as SettingsTab)}
            className="shrink-0 px-4 py-2.5 text-sm font-medium text-[#F3E7D4]/80 transition hover:text-[#FFF6DB]"
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "account" && (
        <>
          <section className="portal-surface rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#D6A45F]/45 bg-[#10243A] text-[#F4D69A]">
                  <UserRound className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#F3E7D4]">
                    {settings.displayName || auth.user?.fullName || "Local Preview User"}
                  </h2>
                  <p className="text-xs text-[#F3E7D4]/62">
                    {demoMode
                      ? "SETU DEMO EXPERIENCE · isolated under localStorage key setu_demo_state_v1 (separate from real accounts)"
                      : auth.authenticated
                        ? `Verified Supabase session${auth.user?.email ? ` · ${auth.user.email}` : ""}`
                        : "Local Preview · Supabase Auth & backend APIs await environment configuration"}
                  </p>
                </div>
              </div>
              {demoMode ? (
                <Link href="/landing" className="landing-cta-outline min-h-10 px-4 text-xs">
                  <LogOut className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
                  <span>Exit Demo</span>
                </Link>
              ) : auth.authenticated ? (
                <SignOutButton />
              ) : (
                <Link href="/login" className="landing-cta-outline min-h-10 px-4 text-xs">
                  <LogIn className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
                  <span>Sign in page</span>
                </Link>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#D6A45F]/14 pt-4 sm:grid-cols-3">
              <label htmlFor="settings-display-name" className="text-xs text-[#F4D69A]">
                Display name
                <input
                  id="settings-display-name"
                  name="displayName"
                  type="text"
                  value={settings.displayName}
                  onChange={(e) => updateSettings({ displayName: e.target.value })}
                  placeholder="Your first name"
                  className="portal-input mt-1.5"
                />
              </label>
              <label htmlFor="settings-language" className="text-xs text-[#F4D69A]">
                Preferred language
                <select
                  id="settings-language"
                  name="preferredLanguage"
                  value={settings.preferredLanguage}
                  onChange={(e) =>
                    updateSettings({ preferredLanguage: e.target.value as SupportedLocale })
                  }
                  className="portal-input mt-1.5"
                >
                  {SETU_LOCALES.map((loc) => (
                    <option key={loc.code} value={loc.code} className="bg-[#081522]">
                      {loc.nativeLabel} — {loc.label}
                    </option>
                  ))}
                </select>
              </label>
              <label htmlFor="settings-timezone" className="text-xs text-[#F4D69A]">
                Time zone
                <select
                  id="settings-timezone"
                  name="timeZone"
                  value={settings.timeZone ?? "Asia/Kolkata"}
                  onChange={(e) => updateSettings({ timeZone: e.target.value })}
                  className="portal-input mt-1.5"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz} className="bg-[#081522]">
                      {tz}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* Tri-State Theme Selector (Preserving Setu Brand Palette) */}
          <section className="portal-surface rounded-3xl p-6 space-y-4">
            <div>
              <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
                Portal Appearance
              </h2>
              <p className="mt-0.5 text-xs text-[#F3E7D4]/62">
                Midnight Navy (Dark), Warm Ivory (Light), or follow your device preference. Intro,
                landing, and sign-in keep their approved cinematic night identity.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                { key: "dark", label: "Dark (Midnight Navy)", icon: Moon },
                { key: "light", label: "Light (Warm Ivory)", icon: Sun },
                { key: "system", label: "System default", icon: Monitor },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = (settings.theme ?? "dark") === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateSettings({ theme: opt.key as "dark" | "light" | "system" })}
                    className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl border px-4 text-xs font-medium transition ${
                      active
                        ? "border-[#F4D69A] bg-[#D6A45F]/20 text-[#FFF6DB]"
                        : "border-[#D6A45F]/22 bg-[#081522]/45 text-[#F3E7D4]/76 hover:border-[#D6A45F]/48"
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[#F4D69A]" aria-hidden="true" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {tab === "privacy" && (
        <>
          <section className="portal-surface rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
                Explicit Consent Purposes
              </h2>
              <IntegrationBadge
                label={
                  demoMode
                    ? "Demo only"
                    : remoteSyncActive
                      ? "Synced with Supabase"
                      : "Local preview"
                }
                tone={demoMode ? "demo" : remoteSyncActive ? "local" : "backend"}
              />
            </div>
            <div className="space-y-3 text-sm">
              {[
                {
                  key: "voice_processing",
                  title: "Voice processing",
                  desc: "Turns microphone audio on only when you explicitly start a voice session.",
                },
                {
                  key: "ai_assisted_features",
                  title: "AI-assisted summaries & briefings",
                  desc: "Allows Setu to prepare Pre-Call Briefings and plain-language explanations.",
                },
                {
                  key: "family_info_sharing",
                  title: "Family Circle sharing",
                  desc: "Controls whether approved updates appear inside your connected family space.",
                },
                {
                  key: "notifications",
                  title: "In-app reminders & alerts",
                  desc: "Shows upcoming appointments, commitments, and activity updates.",
                },
              ].map((item) => {
                const k = item.key as "voice_processing" | "ai_assisted_features" | "family_info_sharing" | "notifications";
                return (
                  <label
                    key={k}
                    className="flex items-start justify-between gap-4 rounded-2xl border border-[#D6A45F]/14 bg-[#081522]/45 px-4 py-3 cursor-pointer"
                  >
                    <div>
                      <p className="font-medium text-[#F3E7D4]">{item.title}</p>
                      <p className="mt-0.5 text-xs text-[#F3E7D4]/60">{item.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={consents[k]}
                      onChange={() => toggleConsent(k)}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#D6A45F]"
                    />
                  </label>
                );
              })}

              {/* Capability-Locked Channels */}
              {[
                {
                  title: "WhatsApp notifications",
                  desc: "Disabled by default until official WhatsApp Business provider keys are configured.",
                },
                {
                  title: "Automated voice calling",
                  desc: "Disabled by default until telephony integration and explicit consent flows are verified.",
                },
              ].map((locked) => (
                <div
                  key={locked.title}
                  className="flex items-start justify-between gap-4 rounded-2xl border border-[#C87958]/28 bg-[#081522]/36 px-4 py-3 opacity-85"
                >
                  <div>
                    <p className="font-medium text-[#F3E7D4]">{locked.title}</p>
                    <p className="mt-0.5 text-xs text-[#F3E7D4]/60">{locked.desc}</p>
                  </div>
                  <IntegrationBadge label="Locked Off" tone="locked" />
                </div>
              ))}
            </div>
          </section>

          <section className="portal-surface rounded-3xl border-[#C87958]/32 p-6">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C87958]/18 text-[#F4D69A]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-[#F3E7D4]">Voice Cloning</h2>
                  <IntegrationBadge label="Locked Off" tone="locked" />
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#F3E7D4]/68">
                  By Setu safety policy, voice cloning is permanently disabled by default and
                  requires explicit informed consent workflows and backend verification.
                </p>
              </div>
            </div>
          </section>

          <section className="portal-surface rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F4D69A]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Data ownership &amp; deletion</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Family", value: family ? "Active" : "Empty" },
                { label: "Members", value: String(members.length) },
                { label: "Memories & Stories", value: String(memories.length + stories.length) },
                { label: "Private Docs", value: String(documents.length) },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-[#D6A45F]/14 bg-[#081522]/52 px-4 py-3 text-center"
                >
                  <p className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F4D69A]">
                    {stat.value}
                  </p>
                  <p className="mt-0.5 text-[0.7rem] text-[#F3E7D4]/62">{stat.label}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => void handleExport()}
                className="landing-cta-outline min-h-10 px-4 text-xs"
              >
                <Download className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
                <span>Download personal data (JSON)</span>
              </button>

              {demoMode && (
                <button
                  type="button"
                  onClick={() => {
                    restoreDemoData();
                    showToast("Restored original Raju Family demo data.");
                  }}
                  className="landing-cta-gold min-h-10 px-4 text-xs"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Restore sample data</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#C87958]/42 px-4 text-xs font-medium text-[#C87958] hover:bg-[#C87958]/16"
              >
                <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{demoMode ? "Reset demo" : "Reset local workspace"}</span>
              </button>

              {!demoMode && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAccount(true)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#C87958]/42 px-4 text-xs font-medium text-[#F5B09A] hover:bg-[#C87958]/16"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Request account deletion</span>
                </button>
              )}
            </div>

            {exportRequestInfo && (
              <p className="rounded-xl border border-[#D6A45F]/32 bg-[#081522]/60 px-3.5 py-2.5 text-xs text-[#F4D69A]">
                {exportRequestInfo}
              </p>
            )}

            {deletionRequestInfo && (
              <p className="rounded-xl border border-[#C87958]/45 bg-[#C87958]/14 px-3.5 py-2.5 text-xs text-[#FFF6DB]">
                Account deletion status: <strong>{deletionRequestInfo.status}</strong>
                {deletionRequestInfo.id ? ` (ref ${deletionRequestInfo.id}…)` : ""} —{" "}
                {deletionRequestInfo.message}
              </p>
            )}
          </section>
        </>
      )}

      {tab === "accessibility" && (
        <section className="portal-surface rounded-3xl p-6 space-y-4">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-medium text-[#F3E7D4]">
            Voice, Readability &amp; Motion
          </h2>
          <div className="space-y-3 text-sm">
            {[
              {
                key: "speakResponses",
                title: "Speak assistant replies aloud",
                desc: "Uses Sarvam Bulbul TTS when configured, otherwise browser speech synthesis.",
              },
              {
                key: "largeTextMode",
                title: "Larger text mode",
                desc: "Increases typography slightly across the portal for comfortable reading.",
              },
              {
                key: "simplifiedElderMode",
                title: "Simplified elder-friendly mode",
                desc: "Saves your preference for calmer guided flows and larger controls.",
              },
              {
                key: "reducedMotionPref",
                title: "Reduce animations & motion",
                desc: "Minimizes transitions and particle motion inside the portal.",
              },
              {
                key: "highContrastMode",
                title: "High contrast borders",
                desc: "Strengthens card and control outlines for clearer visual separation.",
              },
              {
                key: "recordingConsentDefault",
                title: "Remind me to confirm recording consent",
                desc: "Requires explicit narrator acknowledgement before saving StoryWorld audio.",
              },
            ].map((item) => {
              const key = item.key as
                | "speakResponses"
                | "largeTextMode"
                | "simplifiedElderMode"
                | "reducedMotionPref"
                | "highContrastMode"
                | "recordingConsentDefault";
              return (
                <label
                  key={key}
                  className="flex items-start justify-between gap-4 rounded-2xl border border-[#D6A45F]/14 bg-[#081522]/45 px-4 py-3 cursor-pointer"
                >
                  <div>
                    <p className="font-medium text-[#F3E7D4]">{item.title}</p>
                    <p className="mt-0.5 text-xs text-[#F3E7D4]/60">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings[key])}
                    onChange={(e) => updateSettings({ [key]: e.target.checked })}
                    className="mt-1 h-4 w-4 shrink-0 accent-[#D6A45F]"
                  />
                </label>
              );
            })}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmReset}
        title={demoMode ? "Reset demo workspace?" : "Clear local workspace?"}
        description={
          demoMode
            ? "This restores the original fictional Raju Family demo dataset inside setu_demo_state_v1."
            : "This clears all locally saved items inside setu_portal_state_v1. Real backend records are unaffected."
        }
        confirmLabel={demoMode ? "Reset demo" : "Confirm clear all"}
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetWorkspace();
          setConfirmReset(false);
          showToast(demoMode ? "Demo reset to original sample data." : "Local workspace cleared.");
        }}
      />

      <ConfirmDialog
        open={confirmDeleteAccount}
        title="Request account deletion?"
        description={
          remoteSyncActive
            ? "This submits an audited account-deletion request to Supabase (status: requested). Your account is not erased instantaneously so accidental taps remain reversible."
            : "Sign in with a connected account to submit a server-side deletion request."
        }
        confirmLabel={submittingDeletion ? "Submitting..." : remoteSyncActive ? "Submit deletion request" : "Acknowledge"}
        destructive
        onCancel={() => setConfirmDeleteAccount(false)}
        onConfirm={() => {
          void handleConfirmDeletion();
        }}
      />
    </div>
  );
}
