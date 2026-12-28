"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { VoiceSessionOverlay } from "@/components/assistant/VoiceSessionOverlay";
import type { ServerSessionState } from "@/lib/auth/session";
import type { AssistantVisualState } from "@/lib/assistant/voice-session";
import { fetchProductionPortalSnapshot } from "@/services/portal-sync";
import { usePortalStore } from "@/stores/portal-store";
import { GlobalSearchModal } from "./GlobalSearchModal";
import { PortalAtmosphere } from "./PortalAtmosphere";
import { type BackendSyncState, PortalProvider } from "./PortalContext";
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
  const [backendSyncState, setBackendSyncState] = useState<BackendSyncState>("idle");
  const [backendSyncError, setBackendSyncError] = useState<string | null>(null);
  const [backendSyncStatus, setBackendSyncStatus] = useState<number>(0);
  const [toast, setToast] = useState<{ message: string; tone: "info" | "success" | "caution" } | null>(null);
  const inFlightSyncRef = useRef<Promise<void> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshBackend = useCallback(async () => {
    if (demoMode || !auth.authenticated) return;
    if (inFlightSyncRef.current) {
      return inFlightSyncRef.current;
    }
    const syncTask = (async () => {
      setBackendSyncState("loading");
      setBackendSyncError(null);
      setBackendSyncStatus(0);
      const result = await fetchProductionPortalSnapshot(auth.user?.id);
      if (!mountedRef.current) return;
      if (!result.ok || !result.snapshot) {
        const msg =
          result.statusCode === 401
            ? "Your session expired. Please sign in again."
            : result.error || "Unable to sync with Setu backend API.";
        setBackendSyncState("error");
        setBackendSyncError(msg);
        setBackendSyncStatus(result.statusCode);
        usePortalStore.getState().setRemoteSyncStatus(false, msg);
        return;
      }
      usePortalStore.setState((curr) => ({
        ...curr,
        ...result.snapshot,
        settings: {
          ...curr.settings,
          ...(result.snapshot?.settings ?? {}),
          voiceCloningEnabled: false,
        },
        hydrated: true,
        mode: "production",
        remoteSyncActive: true,
        remoteSyncError: null,
      }));
      setBackendSyncStatus(200);
      setBackendSyncState("synced");
    })().finally(() => {
      inFlightSyncRef.current = null;
    });
    inFlightSyncRef.current = syncTask;
    return syncTask;
  }, [demoMode, auth.authenticated, auth.user?.id]);

  const remoteSyncError = usePortalStore((s) => s.remoteSyncError);

  useEffect(() => {
    hydrate(
      demoMode ? "Arjun" : auth.user?.fullName?.split(" ")[0],
      demoMode ? "demo" : "production",
      !demoMode && auth.authenticated,
    );
  }, [hydrate, demoMode, auth.user?.fullName, auth.authenticated]);

  useEffect(() => {
    if (demoMode || !auth.authenticated) return;
    void refreshBackend();
  }, [demoMode, auth.authenticated, refreshBackend]);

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
        backendSyncState,
        backendSyncError,
        refreshBackend,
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
              {!demoMode && auth.authenticated && (backendSyncState === "error" || remoteSyncError) && (
                <div
                  role="alert"
                  className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C87958]/45 bg-[#10243A]/90 px-4 py-3 text-sm text-[#F3E7D4]"
                >
                  <span>
                    {backendSyncState === "error"
                      ? backendSyncStatus === 401
                        ? backendSyncError || "Your session expired. Please sign in again."
                        : `Could not load live family data from the backend API${backendSyncError ? `: ${backendSyncError}` : "."}`
                      : `Backend sync error: ${remoteSyncError}`}
                  </span>
                  <div className="flex items-center gap-2">
                    {backendSyncStatus === 401 && (
                      <Link
                        href="/login?next=%2Fapp"
                        className="rounded-lg border border-[#F4D69A]/60 bg-[#D6A45F]/15 px-3 py-1.5 text-xs font-medium text-[#F4D69A] hover:bg-[#D6A45F]/25"
                      >
                        Sign in
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void refreshBackend()}
                      className="rounded-lg border border-[#D6A45F]/55 px-3 py-1.5 text-xs font-medium text-[#F4D69A] hover:bg-[#D6A45F]/15"
                    >
                      Retry sync
                    </button>
                  </div>
                </div>
              )}
              {!demoMode && auth.authenticated && backendSyncState === "loading" && (
                <div
                  role="status"
                  className="mb-5 rounded-xl border border-[#D6A45F]/25 bg-[#10243A]/60 px-4 py-2.5 text-xs text-[#F3E7D4]/80"
                >
                  Syncing your family workspace with Setu…
                </div>
              )}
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
