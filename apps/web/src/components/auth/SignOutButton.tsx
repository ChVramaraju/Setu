"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { AUTH_ROUTES } from "@/lib/auth/config";

export function SignOutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleSignOut = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace(AUTH_ROUTES.login);
      router.refresh();
    }
  };

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={loading}
      className="landing-cta-outline cursor-pointer disabled:opacity-70"
    >
      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{loading ? "Signing out…" : "Sign out"}</span>
    </button>
  );
}
