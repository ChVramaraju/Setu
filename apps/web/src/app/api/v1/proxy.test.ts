import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as chatPost } from "@/app/api/assistant/chat/route";
import { POST as ttsPost } from "@/app/api/assistant/tts/route";
import { GET as proxyGet, POST as proxyPost } from "@/app/api/v1/[...path]/route";
import { setuApiRequest } from "@/services/api-client";

vi.mock("@/lib/auth/session", () => ({
  getServerSession: vi.fn().mockResolvedValue({
    configured: true,
    authenticated: false,
    user: null,
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("BFF proxy & Sarvam route security invariants", () => {
  it("rejects unauthenticated requests to /api/assistant/chat and /api/assistant/tts", async () => {
    const chatReq = new Request("http://localhost:3000/api/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello" }),
    });
    const chatRes = await chatPost(chatReq);
    expect(chatRes.status).toBe(401);
    const chatBody = await chatRes.json();
    expect(chatBody.code).toBe("AUTH_REQUIRED");

    const ttsReq = new Request("http://localhost:3000/api/assistant/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Hello", language: "en-IN" }),
    });
    const ttsRes = await ttsPost(ttsReq);
    expect(ttsRes.status).toBe(401);
    const ttsBody = await ttsRes.json();
    expect(ttsBody.code).toBe("AUTH_REQUIRED");
  });

  it("rejects unauthenticated /api/v1/* proxy calls and cross-origin mutations", async () => {
    const unauthReq = new NextRequest("http://localhost:3000/api/v1/families", {
      method: "GET",
    });
    const unauthRes = await proxyGet(unauthReq, {
      params: Promise.resolve({ path: ["families"] }),
    });
    expect(unauthRes.status).toBe(401);
    expect((await unauthRes.json()).code).toBe("AUTH_REQUIRED");

    const csrfReq = new NextRequest("http://localhost:3000/api/v1/families", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    const csrfRes = await proxyPost(csrfReq, {
      params: Promise.resolve({ path: ["families"] }),
    });
    expect(csrfRes.status).toBe(403);
    expect((await csrfRes.json()).code).toBe("CSRF_ORIGIN_MISMATCH");
  });

  it("preserves flat FastAPI error envelopes in setuApiRequest", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        headers: new Headers({
          "content-type": "application/json",
          "x-request-id": "req-abc",
        }),
        json: async () => ({
          code: "CAPABILITY_LOCKED",
          message: "Voice cloning is locked off.",
          status: 403,
          retryable: false,
        }),
      }),
    );

    const res = await setuApiRequest("/api/v1/me/consents/voice_cloning", {
      method: "PATCH",
      body: { granted: true },
    });
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe("CAPABILITY_LOCKED");
    expect(res.error?.message).toBe("Voice cloning is locked off.");
    expect(res.error?.retryable).toBe(false);
    expect(res.requestId).toBe("req-abc");
  });
});
