"use client";

import { CheckCircle2, Info, X } from "lucide-react";

interface ToastBannerProps {
  message: string | null;
  tone?: "info" | "success" | "caution";
  onDismiss: () => void;
}

export function ToastBanner({ message, tone = "success", onDismiss }: ToastBannerProps) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed right-4 bottom-24 z-50 flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-xs shadow-2xl backdrop-blur-xl lg:bottom-6 ${
        tone === "caution"
          ? "border-[#C87958]/60 bg-[#1a1312]/94 text-[#F3E7D4]"
          : "border-[#F4D69A]/45 bg-[#0c1e32]/94 text-[#FFF6DB]"
      }`}
    >
      {tone === "info" ? (
        <Info className="h-4 w-4 shrink-0 text-[#F4D69A]" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F4D69A]" aria-hidden="true" />
      )}
      <span className="flex-1 leading-snug">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="text-[#F3E7D4]/68 hover:text-[#FFF6DB]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
