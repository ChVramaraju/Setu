import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HomeWorkspace } from "@/components/home/HomeWorkspace";
import { PortalShell } from "@/components/portal/PortalShell";
import { VoiceSessionOverlay } from "@/components/assistant/VoiceSessionOverlay";
import { YouWorkspace } from "@/components/you/YouWorkspace";
import {
  analyzeSuspiciousContent,
  buildPreCallBriefing,
  extractDocumentInsights,
} from "@/lib/portal/heuristics";
import { SETU_LOCALES } from "@/lib/portal/languages";
import { SETU_CONTRACT_REGISTRY } from "@/services/contracts";
import { getPublicFeatureFlags } from "@/services/feature-flags";
import { createEmptySnapshot, usePortalStore } from "@/stores/portal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  window.localStorage.clear();
  usePortalStore.setState({ ...createEmptySnapshot(), hydrated: true });
  vi.restoreAllMocks();
});

describe("Portal domain heuristics & honesty invariants", () => {
  it("flags high-risk OTP + KYC + link phishing honestly as local-heuristic", () => {
    const res = analyzeSuspiciousContent(
      "URGENT: Your SBI KYC is suspended! Share your OTP immediately at http://bit.ly/fake-kyc",
    );
    expect(res.riskLevel).toBe("high");
    expect(res.analysisSource).toBe("local-heuristic");
    expect(res.indicators.length).toBeGreaterThanOrEqual(3);
  });

  it("returns low caution with honest caveat on neutral message", () => {
    const res = analyzeSuspiciousContent("Hello beta, please call after dinner.");
    expect(res.riskLevel).toBe("low");
    expect(res.analysisSource).toBe("local-heuristic");
    expect(res.explanation).toMatch(/cannot guarantee safety/i);
  });

  it("extracts dates, currency amounts, and category from pasted insurance text", () => {
    const doc = extractDocumentInsights(
      "lic_policy.txt",
      "text/plain",
      240,
      "LIC policy premium due date 15/01/2027 amount ₹12,500.00 before grace period.",
      "private",
    );
    expect(doc.category).toBe("insurance");
    expect(doc.detectedDates).toContain("15/01/2027");
    expect(doc.detectedAmounts.some((a) => a.includes("12,500"))).toBe(true);
    expect(doc.sourceLabel).toBe("local-extraction");
  });

  it("returns zero invented items when workspace is empty", () => {
    expect(buildPreCallBriefing(createEmptySnapshot())).toEqual([]);
  });

  it("builds grounded Pre-Call Briefing items with sources from real workspace state", () => {
    const snap = createEmptySnapshot();
    snap.commitments.push({
      id: "c1",
      familyId: "f1",
      title: "Bring BP medicines",
      ownerName: "You",
      dueLabel: "Saturday",
      category: "promise",
      visibility: "family",
      status: "pending",
      sourceLabel: "Family Connect",
      createdAt: "2026-12-26T10:00:00.000Z",
    });
    const briefing = buildPreCallBriefing(snap);
    expect(briefing.length).toBe(1);
    expect(briefing[0].title).toBe("Bring BP medicines");
    expect(briefing[0].source).toBe("Family Connect");
  });
});

describe("Portal navigation, Home honesty, Voice overlay & safety locks", () => {
  it("renders exactly four primary navigation destinations and honest local preview pill", () => {
    render(
      <PortalShell auth={{ configured: false, authenticated: false, user: null }}>
        <HomeWorkspace />
      </PortalShell>,
    );

    const primaryNavs = screen.getAllByRole("navigation", { name: "Primary" });
    expect(primaryNavs.length).toBeGreaterThanOrEqual(1);
    const desktopLinks = primaryNavs[0].querySelectorAll("a");
    expect(Array.from(desktopLinks).map((a) => a.textContent?.trim())).toEqual([
      "Home",
      "Family",
      "Memories",
      "You",
    ]);

    expect(screen.getByText(/Local Preview · Auth pending/i)).toBeTruthy();
    expect(screen.getByText(/No invented updates here/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Try sample local family/i }));
    expect(screen.getByText(/Sample data/i)).toBeTruthy();
    expect(screen.getAllByText(/Bring monthly medicines/i).length).toBeGreaterThanOrEqual(1);
  }, 15000);

  it("lists all 10 Indian languages inside VoiceSessionOverlay and supports text turn fallback", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }),
    );

    render(
      <VoiceSessionOverlay
        open
        onClose={vi.fn()}
        onMetricsChange={vi.fn()}
      />,
    );

    const select = screen.getByLabelText("Conversation language");
    expect(select.querySelectorAll("option").length).toBe(SETU_LOCALES.length);
    expect(SETU_LOCALES.length).toBe(10);

    const input = screen.getByLabelText("Type a message to Setu");
    fireEvent.change(input, { target: { value: "Anything important before I call home?" } });
    fireEvent.click(screen.getByLabelText("Send message to Setu"));

    await waitFor(() => {
      expect(screen.getByText(/no pending commitments/i)).toBeTruthy();
    });
    expect(screen.getByText(/Setu · Local orchestrator/i)).toBeTruthy();
  }, 15000);

  it("keeps Voice Cloning, WhatsApp, and Voice Calling locked off inside YouWorkspace Privacy & Consent tab", () => {
    render(
      <PortalShell auth={{ configured: false, authenticated: false, user: null }}>
        <YouWorkspace />
      </PortalShell>,
    );

    fireEvent.click(screen.getByRole("tab", { name: /Privacy & Consent/i }));
    expect(screen.getAllByText(/Locked Off/i).length).toBeGreaterThanOrEqual(3);
    expect(usePortalStore.getState().settings.voiceCloningEnabled).toBe(false);
    expect(getPublicFeatureFlags().voiceCloningEnabled).toBe(false);
    expect(getPublicFeatureFlags().whatsappNotificationsEnabled).toBe(false);
    expect(getPublicFeatureFlags().voiceCallingEnabled).toBe(false);
    expect(SETU_CONTRACT_REGISTRY.length).toBe(24);
    expect(SETU_CONTRACT_REGISTRY.every((entry) => entry.path.startsWith("/api/"))).toBe(true);
  });
});
