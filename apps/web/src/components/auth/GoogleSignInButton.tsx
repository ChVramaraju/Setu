"use client";

import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { Loader2 } from "lucide-react";

interface GoogleSignInButtonProps {
  nextPath: string;
  configured: boolean;
  onUnconfigured?: () => void;
  disabled?: boolean;
}

/**
 * Official 4-color Google "G" mark per Google Sign-In branding guidelines,
 * rendered on a luminous warm-ivory pill echoing the approved Setu reference.
 */
function GoogleGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[1.15rem] w-[1.15rem] shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function GoogleSignInButton({
  nextPath,
  configured,
  onUnconfigured,
  disabled = false,
}: GoogleSignInButtonProps) {
  const [loading, setLoading] = useState(false);

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (loading || disabled) {
      e.preventDefault();
      return;
    }
    if (!configured) {
      e.preventDefault();
      onUnconfigured?.();
      return;
    }
    setLoading(true);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLAnchorElement>) => {
    if (e.key === " ") {
      e.preventDefault();
      e.currentTarget.click();
    }
  };

  return (
    <a
      href={`/api/auth/google?next=${encodeURIComponent(nextPath)}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role="button"
      aria-disabled={loading || disabled}
      className={`group relative flex min-h-12 w-full items-center justify-center gap-3 rounded-full border border-[#FFF6DB]/75 bg-gradient-to-r from-[#FFF8E6] via-[#F7DFAC] to-[#EAC27D] px-6 text-[0.94rem] font-semibold text-[#1A1612] shadow-[0_10px_36px_rgb(244_214_154_/_28%)] transition-all duration-200 hover:-translate-y-[1px] hover:shadow-[0_14px_44px_rgb(244_214_154_/_40%)] hover:brightness-[1.03] active:translate-y-0 ${
        loading || disabled ? "pointer-events-none opacity-70" : "cursor-pointer"
      }`}
    >
      {loading ? (
        <Loader2 className="h-4.5 w-4.5 animate-spin text-[#1A1612]" aria-hidden="true" />
      ) : (
        <GoogleGlyph />
      )}
      <span>{loading ? "Redirecting to Google…" : "Continue with Google"}</span>
    </a>
  );
}
