"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { ConfirmDialog } from "@/components/portal/ui/ConfirmDialog";
import { usePortalContext } from "@/components/portal/PortalContext";
import { remoteShareSafetyAnalysis } from "@/services/portal-sync";
import { usePortalStore } from "@/stores/portal-store";

const RISK_LABELS: Record<"low" | "caution" | "high" | "unknown", string> = {
  low: "Low risk",
  caution: "Needs attention",
  high: "High risk",
  unknown: "Unable to determine",
};

export function SafetyWorkspace() {
  const { demoMode, basePath, showToast } = usePortalContext();
  const family = usePortalStore((s) => s.family);
  const remoteSyncActive = usePortalStore((s) => s.remoteSyncActive);
  const scamChecks = usePortalStore((s) => s.scamChecks);
  const members = usePortalStore((s) => s.members);
  const runScamCheck = usePortalStore((s) => s.runScamCheck);
  const shareScamCheck = usePortalStore((s) => s.shareScamCheck);
  const deleteScamCheck = usePortalStore((s) => s.deleteScamCheck);

  const [inputText, setInputText] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [senderInput, setSenderInput] = useState("");
  const [channelInput, setChannelInput] = useState<"sms" | "phone" | "email" | "web" | "unknown">("unknown");
  const [imageName, setImageName] = useState<string | undefined>();
  const [sarvamLive, setSarvamLive] = useState<boolean | null>(null);
  const [pendingShare, setPendingShare] = useState<{
    checkId: string;
    memberName: string;
    memberUserId?: string;
  } | null>(null);

  useEffect(() => {
    if (demoMode) return;
    let cancelled = false;
    fetch("/api/v1/system/capabilities", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { providers?: { sarvam?: boolean } } | null) => {
        if (!cancelled && d?.providers) setSarvamLive(Boolean(d.providers.sarvam));
      })
      .catch(() => {
        if (!cancelled) setSarvamLive(false);
      });
    return () => {
      cancelled = true;
    };
  }, [demoMode]);

  const trustedMembers = members.filter((m) => m.shareSafetyAlerts && !m.isCurrentUser);

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && !urlInput.trim() && !imageName) return;
    runScamCheck(
      inputText.trim() || (urlInput.trim() ? `Link submitted: ${urlInput.trim()}` : `Screenshot attached: ${imageName}`),
      imageName,
      urlInput.trim() || undefined,
      { sender: senderInput, channel: channelInput },
    );
    setInputText("");
    setUrlInput("");
    setSenderInput("");
    setChannelInput("unknown");
    setImageName(undefined);
    showToast(
      demoMode
        ? "Checklist analysis completed locally."
        : "Safety check submitted — OTPs/PINs redacted before storage.",
      "info",
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href={basePath} className="inline-flex items-center gap-1.5 text-xs text-[#F4D69A] hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Home
      </Link>

      <div className="portal-on-dark-scrim relative overflow-hidden rounded-3xl border border-[#D6A45F]/22 bg-[#081522] p-6 sm:p-7">
        <Image
          src="/images/features/scam-shield.jpg"
          alt=""
          fill
          sizes="(max-width: 1024px) 100vw, 900px"
          className="object-cover object-[78%_35%] opacity-34"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#081522]/98 via-[#081522]/88 to-[#081522]/45"
        />
        <div className="relative z-10 max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-[0.68rem] font-medium tracking-[0.16em] text-[#F4D69A] uppercase">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Scam Shield
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-[clamp(2rem,3.4vw,2.8rem)] font-medium text-[#F3E7D4]">
            Check a suspicious message
          </h1>
          <p className="mt-1.5 text-sm text-[#F3E7D4]/80">
            Paste any SMS, WhatsApp forward, call script, or link to review common scam warning signs
            locally. Automated checks cannot guarantee definitive fraud verdicts — never enter OTPs,
            PINs, CVVs, or passwords here.
          </p>
        </div>
      </div>

      <form onSubmit={handleAnalyze} className="portal-surface-elevated rounded-3xl p-6 space-y-4">
        <label htmlFor="scam-input" className="text-xs font-medium text-[#F4D69A]">
          Suspicious message or link
        </label>
        <textarea
          id="scam-input"
          rows={4}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Paste the message text here (remove any real OTP or account number before pasting)..."
          className="portal-input"
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="scam-url-input" className="text-xs font-medium text-[#F4D69A]">
              Suspicious URL (optional)
            </label>
            <input
              id="scam-url-input"
              name="suspiciousUrl"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.invalid/verify"
              className="portal-input mt-1.5 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="scam-sender-input" className="text-xs font-medium text-[#F4D69A]">
                Sender (optional)
              </label>
              <input
                id="scam-sender-input"
                name="sender"
                type="text"
                value={senderInput}
                onChange={(e) => setSenderInput(e.target.value)}
                placeholder="+91... or email"
                className="portal-input mt-1.5 text-xs"
              />
            </div>
            <div>
              <label htmlFor="scam-channel-select" className="text-xs font-medium text-[#F4D69A]">
                Channel
              </label>
              <select
                id="scam-channel-select"
                name="channel"
                value={channelInput}
                onChange={(e) =>
                  setChannelInput(e.target.value as "sms" | "phone" | "email" | "web" | "unknown")
                }
                className="portal-input mt-1.5 text-xs"
              >
                <option value="unknown" className="bg-[#081522]">Unknown</option>
                <option value="sms" className="bg-[#081522]">SMS</option>
                <option value="phone" className="bg-[#081522]">Phone call</option>
                <option value="email" className="bg-[#081522]">Email</option>
                <option value="web" className="bg-[#081522]">Web link</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-[#D6A45F]/34 bg-[#081522]/70 px-4 text-xs text-[#F3E7D4]/85 hover:border-[#F4D69A]">
            <Upload className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
            <span>{imageName ? imageName : "Attach screenshot (metadata only)"}</span>
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => setImageName(e.target.files?.[0]?.name)}
            />
          </label>
          <button type="submit" disabled={!inputText.trim() && !urlInput.trim() && !imageName} className="landing-cta-gold min-h-10 px-6 text-xs disabled:opacity-40">
            Analyze warning signs
          </button>
        </div>
        <p className="text-[0.68rem] text-[#F3E7D4]/52">
          {demoMode
            ? "Illustrative demo analysis · deterministic local checklist (no external AI model called)."
            : sarvamLive
              ? "Live Sarvam 105B contextual reasoning active — OTPs, PINs & long digits are redacted before analysis and storage."
              : "Source: local-heuristic checklist · live Sarvam 105B contextual reasoning activates once API credentials are configured."}
        </p>
      </form>

      {/* Check History */}
      <section className="space-y-3">
        {scamChecks.length === 0 ? (
          <div className="portal-surface rounded-2xl px-6 py-8 text-center text-xs text-[#F3E7D4]/60">
            No checks yet. Everything you inspect stays private inside your browser unless you
            explicitly choose to share it with a trusted family member.
          </div>
        ) : (
          scamChecks.map((check) => (
            <article
              key={check.id}
              className={`portal-surface rounded-3xl p-5 space-y-3 ${
                check.riskLevel === "high"
                  ? "border-[#C87958]/65"
                  : check.riskLevel === "caution"
                    ? "border-[#D6A45F]/52"
                    : "border-[#D6A45F]/22"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className={`h-4 w-4 ${
                      check.riskLevel === "high" ? "text-[#F09A82]" : "text-[#F4D69A]"
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[0.7rem] font-semibold uppercase tracking-[0.12em] ${
                      check.riskLevel === "high"
                        ? "border border-[#C87958]/70 bg-[#C87958]/18 text-[#F5B09A]"
                        : "text-[#F4D69A]"
                    }`}
                  >
                    {RISK_LABELS[check.riskLevel]}
                  </span>
                  <span className="rounded-full border border-[#D6A45F]/22 bg-[#081522]/60 px-2 py-0.5 text-[0.65rem] text-[#F3E7D4]/60">
                    {demoMode ? "Illustrative demo analysis" : check.analysisSource}
                    {typeof check.confidence === "number"
                      ? ` · ${Math.round(check.confidence * 100)}% confidence`
                      : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteScamCheck(check.id)}
                  aria-label="Delete scam check"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#C87958]/32 text-[#C87958]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <p className="rounded-xl bg-[#081522]/60 px-3.5 py-2.5 text-xs text-[#F3E7D4]/80">
                &ldquo;{check.submittedText}&rdquo;
              </p>
              <p className="text-sm text-[#F3E7D4]">{check.explanation}</p>

              <ul className="list-disc space-y-1 pl-5 text-xs text-[#F3E7D4]/76">
                {check.indicators.map((ind) => (
                  <li key={ind}>{ind}</li>
                ))}
              </ul>

              <div className="rounded-xl border border-[#D6A45F]/16 bg-[#081522]/45 p-3.5 text-xs">
                <p className="font-medium text-[#F4D69A]">Safer next steps</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[#F3E7D4]/74">
                  {check.safeNextSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
              </div>

              {/* Explicit Trusted-Member Share */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <Share2 className="h-3.5 w-3.5 text-[#F4D69A]" aria-hidden="true" />
                {check.sharedWithMemberName ? (
                  <span className="text-[#F4D69A]">
                    {!demoMode && remoteSyncActive
                      ? `Shared safely with ${check.sharedWithMemberName}`
                      : `Marked to share with ${check.sharedWithMemberName} (local note)`}
                  </span>
                ) : trustedMembers.length > 0 ? (
                  trustedMembers.map((m) => {
                    const awaitingServerId =
                      !demoMode && remoteSyncActive && check.id.startsWith("scm_");
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={awaitingServerId}
                        onClick={() =>
                          setPendingShare({
                            checkId: check.id,
                            memberName: m.name,
                            memberUserId: m.userId,
                          })
                        }
                        className="rounded-full border border-[#D6A45F]/32 px-3 py-1 text-[0.7rem] text-[#F3E7D4] hover:border-[#F4D69A] disabled:opacity-45"
                      >
                        {awaitingServerId ? "Saving check..." : `Share with ${m.name}`}
                      </button>
                    );
                  })
                ) : (
                  <span className="text-[#F3E7D4]/56">
                    Add a trusted relative in Family Circle to share checks quickly.
                  </span>
                )}
              </div>
            </article>
          ))
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingShare)}
        title="Share warning check?"
        description={
          pendingShare
            ? !demoMode && remoteSyncActive && pendingShare.memberUserId
              ? `This shares the minimized warning summary (never raw OTPs) with ${pendingShare.memberName} inside your family space.`
              : `This records a local note to share this check with ${pendingShare.memberName}. No SMS or email is sent automatically.`
            : ""
        }
        confirmLabel="Confirm share"
        onCancel={() => setPendingShare(null)}
        onConfirm={() => {
          if (pendingShare) {
            shareScamCheck(pendingShare.checkId, pendingShare.memberName);
            if (!demoMode && remoteSyncActive && family?.id && pendingShare.memberUserId) {
              void remoteShareSafetyAnalysis(pendingShare.checkId, {
                familyId: family.id,
                sharedWithUserId: pendingShare.memberUserId,
              }).then((res) => {
                if (res.ok) {
                  showToast(`Shared safely with ${pendingShare.memberName}.`, "success");
                } else {
                  showToast(res.error?.message || "Could not share safety alert.", "caution");
                }
              });
            } else {
              showToast(`Marked to share with ${pendingShare.memberName} (local note).`, "success");
            }
          }
          setPendingShare(null);
        }}
      />
    </div>
  );
}
