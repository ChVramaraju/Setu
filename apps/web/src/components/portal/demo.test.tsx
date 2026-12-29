import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomeWorkspace } from "@/components/home/HomeWorkspace";
import { PortalShell } from "@/components/portal/PortalShell";
import { VoiceSessionOverlay } from "@/components/assistant/VoiceSessionOverlay";
import { createEmptySnapshot, usePortalStore } from "@/stores/portal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/demo",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  window.localStorage.clear();
  usePortalStore.setState({ ...createEmptySnapshot(), hydrated: false, mode: "production" });
  vi.restoreAllMocks();
});

describe("Setu Hackathon Demo Experience (/demo)", () => {
  it("auto-populates The Raju Family in isolated demo storage without touching real portal state", async () => {
    window.localStorage.setItem(
      "setu_portal_state_v1",
      JSON.stringify({ ...createEmptySnapshot(), settings: { ...createEmptySnapshot().settings, displayName: "RealUser" } }),
    );

    render(
      <PortalShell demoMode auth={{ configured: false, authenticated: false, user: null }}>
        <HomeWorkspace />
      </PortalShell>,
    );

    await waitFor(() => {
      expect(screen.getAllByText(/The Raju Family/i).length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getAllByText(/SETU DEMO EXPERIENCE/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Exit Demo/i)).toBeTruthy();
    expect(screen.getByText(/Your family has a few things to share/i)).toBeTruthy();
    expect(screen.getByText(/Before you call home/i)).toBeTruthy();
    expect(screen.getByText(/Play Briefing/i)).toBeTruthy();

    // Production storage key stays completely untouched
    const prodRaw = JSON.parse(window.localStorage.getItem("setu_portal_state_v1") || "{}");
    expect(prodRaw.settings.displayName).toBe("RealUser");
    expect(window.localStorage.getItem("setu_demo_state_v1")).toBeTruthy();

    // All 6 fictional members seeded with photographic portraits
    const demoState = usePortalStore.getState();
    expect(demoState.members.length).toBe(6);
    expect(demoState.members.every((m) => Boolean(m.photoUrl))).toBe(true);
    expect(demoState.documents[0]?.fileName).toBe("Family_Insurance_Policy_Demo.pdf");
    expect(demoState.scamChecks[0]?.riskLevel).toBe("high");
    expect(demoState.commitments.some((c) => c.status === "completed")).toBe(true);
  }, 15000);

  it("answers Pre-Call Briefing in VoiceSessionOverlay offline tagged Local Demo Assistant", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    usePortalStore.getState().hydrate("Arjun", "demo");

    render(
      <VoiceSessionOverlay
        open
        demoMode
        onClose={vi.fn()}
        onMetricsChange={vi.fn()}
      />,
    );

    const input = screen.getByLabelText("Type a message to Setu");
    fireEvent.change(input, { target: { value: "Setu, what should I know before calling home?" } });
    fireEvent.click(screen.getByLabelText("Send message to Setu"));

    await waitFor(() => {
      expect(screen.getAllByText(/Bring fresh groceries/i).length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText(/Local Demo Assistant/i).length).toBeGreaterThanOrEqual(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  }, 15000);
});
