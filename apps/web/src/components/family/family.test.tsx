import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FamilyConstellation } from "@/components/family/FamilyConstellation";
import { FamilyWorkspace } from "@/components/family/FamilyWorkspace";
import { PortalProvider } from "@/components/portal/PortalContext";
import { createEmptySnapshot, usePortalStore } from "@/stores/portal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app/family",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

function renderWithPortal(
  ui: React.ReactElement,
  overrides?: {
    demoMode?: boolean;
    refreshBackend?: () => Promise<void>;
    showToast?: (msg: string, tone?: "info" | "success" | "caution") => void;
  },
) {
  return render(
    <PortalProvider
      value={{
        auth: {
          configured: true,
          authenticated: true,
          user: { id: "u-b", email: "puji@example.invalid", fullName: "Pujitha" },
        },
        demoMode: overrides?.demoMode ?? false,
        basePath: overrides?.demoMode ? "/demo" : "/app",
        backendSyncState: "synced",
        backendSyncError: null,
        refreshBackend: overrides?.refreshBackend ?? vi.fn(async () => undefined),
        assistantOpen: false,
        assistantState: "idle",
        assistantLevel: 0,
        openAssistant: vi.fn(),
        closeAssistant: vi.fn(),
        openSearch: vi.fn(),
        closeSearch: vi.fn(),
        showToast: overrides?.showToast ?? vi.fn(),
        setAssistantMetrics: vi.fn(),
      }}
    >
      {ui}
    </PortalProvider>,
  );
}

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  usePortalStore.setState({
    ...createEmptySnapshot(),
    hydrated: true,
    mode: "production",
    remoteSyncActive: true,
    remoteSyncError: null,
  });
});

describe("FamilyConstellation interactive statistics", () => {
  it("renders all 4 stat controls as accessible buttons even at zero counts", () => {
    const onSelectStat = vi.fn();
    render(
      <FamilyConstellation
        members={[]}
        selectedMemberId={null}
        sharedMemoriesCount={0}
        pendingInvitesCount={0}
        recentActivityCount={0}
        activeStat="memories"
        onSelectMember={vi.fn()}
        onSelectStat={onSelectStat}
      />,
    );

    const connectedBtn = screen.getByRole("button", { name: /Show 0 connected family members/i });
    const memoriesBtn = screen.getByRole("button", { name: /Show 0 shared family memories/i });
    const invitesBtn = screen.getByRole("button", { name: /Show 0 pending invitations/i });
    const updatesBtn = screen.getByRole("button", { name: /Show 0 recent family updates/i });

    expect(memoriesBtn.getAttribute("aria-pressed")).toBe("true");
    expect(connectedBtn.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(connectedBtn);
    fireEvent.click(invitesBtn);
    fireEvent.click(updatesBtn);

    expect(onSelectStat).toHaveBeenNthCalledWith(1, "connected");
    expect(onSelectStat).toHaveBeenNthCalledWith(2, "invitations");
    expect(onSelectStat).toHaveBeenNthCalledWith(3, "updates");
  });
});

describe("FamilyWorkspace invitations & interactive stat sections", () => {
  it("shows received invitation banner even without a family and accepts via backend", async () => {
    const refreshBackend = vi.fn(async () => undefined);
    const showToast = vi.fn();
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({ accepted: true, family_id: "fam-a" }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    usePortalStore.setState({
      family: null,
      receivedInvitations: [
        {
          id: "inv-1",
          familyId: "fam-a",
          familyName: "The Raju Family",
          familySymbol: "bridge",
          inviterName: "Vramaraju",
          recipientName: "Pujitha",
          recipientEmail: "puji@example.invalid",
          relationship: "Sister",
          role: "adult",
          status: "pending",
          createdAt: "2026-12-28T10:00:00.000Z",
          expiresAt: "2027-01-04T10:00:00.000Z",
        },
      ],
    });

    renderWithPortal(<FamilyWorkspace />, { refreshBackend, showToast });

    expect(screen.getByText("The Raju Family")).toBeTruthy();
    expect(screen.getByText(/Vramaraju/i)).toBeTruthy();
    expect(screen.getByText(/Addressed to puji@example\.invalid/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Accept invitation/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/v1/me/invitations/inv-1/accept",
        expect.objectContaining({ method: "POST" }),
      );
      expect(refreshBackend).toHaveBeenCalledTimes(1);
    });
    expect(usePortalStore.getState().receivedInvitations).toEqual([]);
    expect(showToast).toHaveBeenCalledWith("Joined The Raju Family.", "success");
  });

  it("opens honest empty states for all 4 interactive stat pills and hides admin invites from non-admins", () => {
    usePortalStore.setState({
      family: {
        id: "fam-1",
        name: "Raju Family",
        symbol: "bridge",
        createdAt: "2026-12-28T00:00:00.000Z",
      },
      members: [
        {
          id: "m-self",
          familyId: "fam-1",
          userId: "u-b",
          name: "Pujitha",
          relationship: "Sister",
          role: "adult",
          preferredLanguage: "en-IN",
          status: "active",
          shareMemories: true,
          shareBriefings: true,
          shareSafetyAlerts: false,
          isCurrentUser: true,
          joinedAt: "2026-12-28T00:00:00.000Z",
        },
      ],
      memories: [],
      invitations: [],
      messages: [],
    });

    renderWithPortal(<FamilyWorkspace />);

    fireEvent.click(screen.getByRole("button", { name: /Show 1 connected family member/i }));
    expect(screen.getByText(/Connected family members \(1\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Show 0 shared family memories/i }));
    expect(screen.getByText(/No shared memories yet/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Show 0 pending invitations/i }));
    expect(screen.getByText(/Only family admins can view and manage sent invitations/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Show 0 recent family updates/i }));
    expect(screen.getByText(/No messages yet/i)).toBeTruthy();
  });

  it("surfaces 409 duplicate invitation error inline and hides Copy link for reloaded rows without one-time tokens", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          code: "INVITATION_ALREADY_PENDING",
          message: "A pending invitation already exists for this email in your family.",
          status: 409,
          retryable: false,
        }),
      }),
    );

    usePortalStore.setState({
      family: {
        id: "fam-a",
        name: "Raju Family",
        symbol: "bridge",
        createdAt: "2026-12-28T00:00:00.000Z",
      },
      members: [
        {
          id: "m-admin",
          familyId: "fam-a",
          userId: "u-a",
          name: "Vramaraju",
          relationship: "Brother",
          role: "admin",
          preferredLanguage: "en-IN",
          status: "active",
          shareMemories: true,
          shareBriefings: true,
          shareSafetyAlerts: true,
          isCurrentUser: true,
          joinedAt: "2026-12-28T00:00:00.000Z",
        },
      ],
      invitations: [
        {
          id: "inv-existing",
          familyId: "fam-a",
          token: "inv-existing", // Reloaded from GET without one-time secret token
          recipientName: "Pujitha",
          recipientEmail: "puji@example.invalid",
          relationship: "Sister",
          role: "adult",
          status: "pending",
          emailSent: false,
          emailDeliveryStatus: "email_provider_not_configured",
          createdAt: "2026-12-28T00:00:00.000Z",
          expiresAt: "2027-01-04T00:00:00.000Z",
        },
      ],
    });

    renderWithPortal(<FamilyWorkspace />);

    expect(screen.getByText(/In-app ready · Email not configured/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Copy link/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Invite by link/i }));
    fireEvent.change(screen.getByPlaceholderText("Recipient name"), {
      target: { value: "Pujitha" },
    });
    fireEvent.change(screen.getByPlaceholderText("recipient@example.com"), {
      target: { value: "puji@example.invalid" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create 7-day invitation/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/A pending invitation already exists for this email in your family/i),
      ).toBeTruthy();
    });
    expect(usePortalStore.getState().invitations.length).toBe(1);
  });
});
