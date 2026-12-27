"use client";

import { useCallback, useEffect, useState } from "react";
import { VoiceSessionOverlay } from "@/components/assistant/VoiceSessionOverlay";
import type { ServerSessionState } from "@/lib/auth/session";
import type { AssistantVisualState } from "@/lib/assistant/voice-session";
import { usePortalStore } from "@/stores/portal-store";
import { GlobalSearchModal } from "./GlobalSearchModal";
import { PortalAtmosphere } from "./PortalAtmosphere";
import { PortalProvider } from "./PortalContext";
import { PortalHeader } from "./PortalHeader";
import { PortalNavigation } from "./PortalNavigation";
import { WorkspaceTransition } from "./WorkspaceTransition";
import { ToastBanner } from "./ui/ToastBanner";

interface PortalShellProps {
  auth: ServerSessionState;
  demoMode?: boolean;
  children: React.ReactNode;
}

export function PortalShell({ auth, demoMode = false, children }: PortalShellProps) {
  const basePath: "/app" | "/demo" = demoMode ? "/demo" : "/app";
  const hydrate = usePortalStore((s) => s.hydrate);
  const largeTextMode = usePortalStore((s) => s.settings.largeTextMode);
  const highContrastMode = usePortalStore((s) => s.settings.highContrastMode);
  const reducedMotionPref = usePortalStore((s) => s.settings.reducedMotionPref);
  const theme = usePortalStore((s) => s.settings.theme ?? "dark");

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [initialPrompt, setInitialPrompt] = useState<string | null>(null);
  const [assistantState, setAssistantState] = useState<AssistantVisualState>("idle");
  const [assistantLevel, setAssistantLevel] = useState(0);
  const [rippleKey, setRippleKey] = useState(0);
  const [systemPrefersLight, setSystemPrefersLight] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: "info" | "success" | "caution" } | null>(null);

  useEffect(() => {
    hydrate(
      demoMode ? "Arjun" : auth.user?.fullName?.split(" ")[0],
      demoMode ? "demo" : "production",
    );
  }, [hydrate, demoMode, auth.user?.fullName]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const sync = () => setSystemPrefersLight(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  const isLightTheme = theme === "light" || (theme === "system" && systemPrefersLight);

  const openAssistant = useCallback((prompt?: string) => {
    setInitialPrompt(prompt ?? null);
    setRippleKey((k) => k + 1);
    setAssistantOpen(true);
  }, []);

  const closeAssistant = useCallback(() => {
    setAssistantOpen(false);
    setInitialPrompt(null);
  }, []);

  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  const showToast = useCallback((message: string, tone: "info" | "success" | "caution" = "success") => {
    setToast({ message, tone });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3600);
  }, []);

  const setAssistantMetrics = useCallback((state: AssistantVisualState, level: number) => {
    setAssistantState(state);
    setAssistantLevel(level);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <PortalProvider
      value={{
        auth,
        demoMode,
        basePath,
        assistantOpen,
        assistantState,
        assistantLevel,
        openAssistant,
        closeAssistant,
        openSearch,
        closeSearch,
        showToast,
        setAssistantMetrics,
      }}
    >
      <div
        className={`relative flex min-h-[100svh] w-full ${
          isLightTheme ? "portal-theme-light bg-[#f6efe3] text-[#10243a]" : "bg-[#081522] text-[#F3E7D4]"
        } ${largeTextMode ? "portal-large-text" : ""} ${highContrastMode ? "portal-high-contrast" : ""} ${
          reducedMotionPref ? "portal-reduce-motion" : ""
        }`}
      >
        {!isLightTheme && <PortalAtmosphere />}
        {!isLightTheme && rippleKey > 0 && (
          <span
            key={rippleKey}
            aria-hidden="true"
            className="portal-assistant-ripple pointer-events-none fixed top-1/2 left-1/2 z-[1] h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#F4D69A]/48"
          />
        )}

        <div className="relative z-10 flex min-h-[100svh] w-full">
          <PortalNavigation />

          <div className="flex min-w-0 flex-1 flex-col">
            <PortalHeader />

            <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-12">
              <WorkspaceTransition>{children}</WorkspaceTransition>
            </main>
          </div>
        </div>

        <GlobalSearchModal
          open={searchOpen}
          basePath={basePath}
          onClose={closeSearch}
          onAskSetu={(prompt) => openAssistant(prompt)}
        />

        <VoiceSessionOverlay
          open={assistantOpen}
          demoMode={demoMode}
          initialPrompt={initialPrompt}
          onClose={closeAssistant}
          onMetricsChange={setAssistantMetrics}
        />

        <ToastBanner
          message={toast?.message ?? null}
          tone={toast?.tone}
          onDismiss={() => setToast(null)}
        />
      </div>
    </PortalProvider>
  );
}
