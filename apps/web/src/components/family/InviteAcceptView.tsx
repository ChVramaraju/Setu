"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, HeartHandshake } from "lucide-react";
import { usePortalContext } from "@/components/portal/PortalContext";
import { remoteAcceptInvitationByToken } from "@/services/portal-sync";
import { usePortalStore } from "@/stores/portal-store";

export function InviteAcceptView({ token }: { token: string }) {
  const { basePath, demoMode, refreshBackend } = usePortalContext();
  const remoteSyncActive = usePortalStore((s) => s.remoteSyncActive);
  const invitations = usePortalStore((s) => s.invitations);
  const acceptInvitationByToken = usePortalStore((s) => s.acceptInvitationByToken);

  const invite = invitations.find((i) => i.token === token) ?? null;
  const [name, setName] = useState(invite?.recipientName ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; reason?: string } | null>(null);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoMode && remoteSyncActive) {
      setSubmitting(true);
      const res = await remoteAcceptInvitationByToken(token);
      setSubmitting(false);
      if (!res.ok) {
        setResult({
          ok: false,
          reason:
            res.error?.message ||
            "Could not accept this invitation. Check that you are signed in with the invited email address.",
        });
        return;
      }
      await refreshBackend();
      setResult({ ok: true });
      return;
    }
    const res = acceptInvitationByToken(token, name);
    setResult(res);
  };

  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="portal-surface-elevated space-y-4 rounded-3xl p-7 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#F4D69A]/50 bg-[#D6A45F]/18 text-[#F4D69A]">
          <HeartHandshake className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-medium text-[#F3E7D4]">
          Family Circle Invitation
        </h1>

        {result?.ok ? (
          <div className="space-y-4">
            <p className="inline-flex items-center gap-2 text-sm text-[#F4D69A]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Joined the family circle successfully.
            </p>
            <div>
              <Link href={`${basePath}/family`} className="landing-cta-gold min-h-10 px-6 text-xs">
                Open Family Circle
              </Link>
            </div>
          </div>
        ) : !demoMode && remoteSyncActive ? (
          <form onSubmit={(e) => void handleAccept(e)} className="space-y-4 text-left">
            <p className="text-center text-xs leading-relaxed text-[#F3E7D4]/76">
              Setu verifies that your signed-in email matches the invitation recipient before adding
              you to the family circle.
            </p>
            {result?.reason && (
              <p role="alert" className="text-center text-xs text-[#F5B09A]">
                {result.reason}
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="landing-cta-gold min-h-11 w-full text-xs disabled:opacity-50"
            >
              {submitting ? "Verifying & joining..." : "Accept invitation & join circle"}
            </button>
            <div className="text-center">
              <Link href={`${basePath}/family`} className="text-xs text-[#F4D69A] hover:underline">
                View all invitations addressed to your account
              </Link>
            </div>
          </form>
        ) : !invite ? (
          <div className="space-y-3 text-xs text-[#F3E7D4]/70">
            <p>
              This invitation token was not found in the local demo workspace. Sign in with your
              invited Google or email account to view invitations addressed to you.
            </p>
            <Link href={`${basePath}/family`} className="landing-cta-outline min-h-10 px-5 text-xs">
              Back to Family Circle
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleAccept(e)} className="space-y-4 text-left">
            <p className="text-center text-xs text-[#F3E7D4]/76">
              Invited as <strong className="text-[#F4D69A]">{invite.relationship}</strong> ({invite.role}).
              Status: {invite.status}.
            </p>
            {invite.status === "pending" && (
              <>
                <label className="block text-xs text-[#F4D69A]">
                  Your name
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="portal-input mt-1.5"
                    required
                  />
                </label>
                {result?.reason && <p className="text-xs text-[#C87958]">{result.reason}</p>}
                <button type="submit" className="landing-cta-gold min-h-11 w-full text-xs">
                  Accept invitation &amp; join circle
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
