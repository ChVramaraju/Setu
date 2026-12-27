"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, HeartHandshake } from "lucide-react";
import { usePortalContext } from "@/components/portal/PortalContext";
import { usePortalStore } from "@/stores/portal-store";

export function InviteAcceptView({ token }: { token: string }) {
  const { basePath } = usePortalContext();
  const invitations = usePortalStore((s) => s.invitations);
  const acceptInvitationByToken = usePortalStore((s) => s.acceptInvitationByToken);

  const invite = invitations.find((i) => i.token === token) ?? null;
  const [name, setName] = useState(invite?.recipientName ?? "");
  const [result, setResult] = useState<{ ok: boolean; reason?: string } | null>(null);

  const handleAccept = (e: React.FormEvent) => {
    e.preventDefault();
    const res = acceptInvitationByToken(token, name);
    setResult(res);
  };

  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="portal-surface-elevated rounded-3xl p-7 text-center space-y-4">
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
              Joined successfully in this browser workspace.
            </p>
            <div>
              <Link href={`${basePath}/family`} className="landing-cta-gold min-h-10 px-6 text-xs">
                Open Family Circle
              </Link>
            </div>
          </div>
        ) : !invite ? (
          <div className="space-y-3 text-xs text-[#F3E7D4]/70">
            <p>
              This invitation token was not found in the local browser workspace. Live cross-device
              invite acceptance activates once Supabase backend APIs are connected.
            </p>
            <Link href={`${basePath}/family`} className="landing-cta-outline min-h-10 px-5 text-xs">
              Back to Family Circle
            </Link>
          </div>
        ) : (
          <form onSubmit={handleAccept} className="space-y-4 text-left">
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
