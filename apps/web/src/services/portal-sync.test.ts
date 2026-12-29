import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchProductionPortalSnapshot, mapStory } from "./portal-sync";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("portal-sync real BFF hydration & honest error handling", () => {
  it("maps snake_case FastAPI payloads into camelCase PortalSnapshot", async () => {
    const responses: Record<string, unknown> = {
      "/api/v1/me/profile": {
        id: "u1",
        display_name: "Vramaraju",
        preferred_language: "te-IN",
        time_zone: "Asia/Kolkata",
        theme: "dark",
        large_text: true,
        simplified_mode: false,
        reduced_motion: false,
        high_contrast: false,
      },
      "/api/v1/families": {
        items: [
          {
            id: "fam-1",
            name: "Raju Family",
            symbol: "bridge",
            created_at: "2026-12-27T00:00:00Z",
          },
        ],
      },
      "/api/v1/me/consents": {
        items: [
          { purpose: "voice_processing", granted: true },
          { purpose: "voice_cloning", granted: true }, // Must remain locked false client-side
        ],
      },
      "/api/v1/safety/history": {
        items: [
          {
            id: "s1",
            risk_category: "high_risk",
            indicators: ["OTP"],
            explanation: "Possible phishing",
            safe_next_steps: ["Do not share OTP"],
            analysis_source: "local-heuristic",
            created_at: "2026-12-27T00:00:00Z",
          },
        ],
      },
      "/api/v1/documents": { items: [] },
      "/api/v1/notifications": {
        items: [
          {
            id: "n1",
            category: "security",
            title: "Alert",
            detail: "Check safety",
            read_at: null,
            created_at: "2026-12-27T00:00:00Z",
          },
        ],
      },
      "/api/v1/me/trusted-contacts": { items: [] },
      "/api/v1/me/privacy": { approved_location_reminders: false },
      "/api/v1/families/fam-1/members": {
        items: [
          {
            id: "m1",
            family_id: "fam-1",
            user_id: "u1",
            display_name: "Vramaraju",
            relationship_label: "Admin",
            role: "admin",
            preferred_language: "te-IN",
            status: "active",
            can_view_shared_memories: true,
            can_include_in_briefings: true,
            can_receive_safety_alerts: true,
            joined_at: "2026-12-27T00:00:00Z",
          },
        ],
      },
      "/api/v1/families/fam-1/invitations": { items: [] },
      "/api/v1/families/fam-1/commitments": {
        items: [
          {
            id: "c1",
            family_id: "fam-1",
            title: "Call Ammamma",
            requested_by: "Amma",
            due_label: "Tonight",
            category: "promise",
            visibility: "family",
            status: "pending",
            source_label: "Manual",
            created_at: "2026-12-27T00:00:00Z",
          },
        ],
      },
      "/api/v1/families/fam-1/events": { items: [] },
      "/api/v1/families/fam-1/messages": {
        items: [
          {
            id: "msg-1",
            family_id: "fam-1",
            sender_user_id: "u1",
            sender_role: "user",
            kind: "text",
            original_language: "en-IN",
            original_content: "Namaste!",
            created_at: "2026-12-27T00:00:00Z",
          },
        ],
      },
      "/api/v1/families/fam-1/memories": { items: [] },
      "/api/v1/families/fam-1/stories": { items: [] },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => ({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => responses[url] ?? { items: [] },
      })),
    );

    const res = await fetchProductionPortalSnapshot("u1");
    expect(res.ok).toBe(true);
    expect(res.snapshot?.family?.id).toBe("fam-1");
    expect(res.snapshot?.members?.[0]?.isCurrentUser).toBe(true);
    expect(res.snapshot?.messages?.[0]?.senderName).toBe("Vramaraju");
    expect(res.snapshot?.commitments?.[0]?.title).toBe("Call Ammamma");
    expect(res.snapshot?.scamChecks?.[0]?.riskLevel).toBe("high");
    expect(res.snapshot?.notifications?.[0]?.read).toBe(false);
    expect(res.snapshot?.settings?.largeTextMode).toBe(true);
    expect(res.snapshot?.settings?.voiceCloningEnabled).toBe(false);
  });

  it("reports API unreachability honestly instead of returning fake local data", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 502,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({
          code: "API_UNREACHABLE",
          message: "Setu backend API is not reachable right now.",
          status: 502,
          retryable: true,
        }),
      }),
    );

    const res = await fetchProductionPortalSnapshot("u1");
    expect(res.ok).toBe(false);
    expect(res.snapshot).toBeNull();
    expect(res.statusCode).toBe(502);
    expect(res.error).toMatch(/not reachable/i);
  });

  it("stops after 1 call on 401 instead of bursting 8 unauthorized requests", async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => ({
        code: "INVALID_TOKEN",
        message: "Authentication token could not be verified.",
        status: 401,
        retryable: false,
      }),
    });
    vi.stubGlobal("fetch", fetchSpy);

    const res = await fetchProductionPortalSnapshot("u1");
    expect(res.ok).toBe(false);
    expect(res.statusCode).toBe(401);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0]?.[0]).toBe("/api/v1/families");
  });

  it("maps story rows with zero scenes and preserves provider/error_code/updated_at metadata", () => {
    const mapped = mapStory({
      id: "st-1",
      family_id: "fam-1",
      title: "Draft Tale",
      narrator_name: "Elder",
      original_language: "te-IN",
      original_transcript: "మనం కథలు చెప్పుకున్నాం.",
      english_translation: "",
      consent_recorded: true,
      storyboard_approved: false,
      overall_status: "draft",
      visibility: "family",
      scenes: [],
      steps: [
        {
          step_key: "narration_generation",
          status: "pending",
          provider: "bulbul:v4-flash",
          error_code: null,
          updated_at: "2026-12-28T15:53:39Z",
        },
      ],
    });
    expect(mapped.scenes).toEqual([]);
    expect(mapped.processingStages?.[0]).toMatchObject({
      key: "narration_generation",
      status: "pending",
      provider: "bulbul:v4-flash",
      errorCode: null,
      updatedAt: "2026-12-28T15:53:39Z",
    });
  });

  it("hydrates receivedInvitations even when user has no active family and tolerates 404 before migration 000010", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url === "/api/v1/me/invitations") {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({
              items: [
                {
                  id: "inv-b",
                  family_id: "fam-a",
                  family_name: "The Raju Family",
                  family_symbol: "bridge",
                  inviter_name: "Vramaraju",
                  recipient_name: "Pujitha",
                  recipient_email: "puji@example.invalid",
                  relationship_label: "Sister",
                  role: "adult",
                  status: "pending",
                  created_at: "2026-12-28T10:00:00Z",
                  expires_at: "2027-01-04T10:00:00Z",
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({ items: [] }),
        };
      }),
    );

    const res = await fetchProductionPortalSnapshot("u-b");
    expect(res.ok).toBe(true);
    expect(res.snapshot?.family).toBeNull();
    expect(res.snapshot?.receivedInvitations?.[0]).toMatchObject({
      id: "inv-b",
      familyName: "The Raju Family",
      inviterName: "Vramaraju",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url === "/api/v1/me/invitations") {
          return {
            ok: false,
            status: 404,
            headers: new Headers({ "content-type": "application/json" }),
            json: async () => ({ code: "NOT_FOUND", message: "Missing RPC" }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "content-type": "application/json" }),
          json: async () => ({ items: [] }),
        };
      }),
    );

    const fallbackRes = await fetchProductionPortalSnapshot("u-b");
    expect(fallbackRes.ok).toBe(true);
    expect(fallbackRes.snapshot?.receivedInvitations).toEqual([]);
  });
});
