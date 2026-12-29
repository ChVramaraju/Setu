"use client";

import { createContext, useContext } from "react";
import type { ServerSessionState } from "@/lib/auth/session";
import type { AssistantVisualState } from "@/lib/assistant/voice-session";

export type BackendSyncState = "idle" | "loading" | "synced" | "error";

export interface PortalContextValue {
  auth: ServerSessionState;
  demoMode: boolean;
  basePath: "/app" | "/demo";
  backendSyncState: BackendSyncState;
  backendSyncError: string | null;
  refreshBackend: () => Promise<void>;
  assistantOpen: boolean;
  assistantState: AssistantVisualState;
  assistantLevel: number;
  openAssistant: (initialPrompt?: string) => void;
  closeAssistant: () => void;
  openSearch: () => void;
  closeSearch: () => void;
  showToast: (message: string, tone?: "info" | "success" | "caution") => void;
  setAssistantMetrics: (state: AssistantVisualState, level: number) => void;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export function PortalProvider({
  value,
  children,
}: {
  value: PortalContextValue;
  children: React.ReactNode;
}) {
  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortalContext(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) {
    throw new Error("usePortalContext must be used inside PortalShell");
  }
  return ctx;
}
