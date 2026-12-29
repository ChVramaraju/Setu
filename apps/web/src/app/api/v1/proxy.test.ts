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

function makeFakeJwt(claims: Record<string, unknown>): string {
  const hdr = Buffer.from(JSON.stringify({ alg: "ES256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${hdr}.${body}.sig`;
}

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

  it("coalesces concurrent refreshes for an expired access token into a single Supabase call", async () => {
    process.env.SUPABASE_URL = "https://setu-test.supabase.co";
    process.env.SUPABASE_ANON_KEY = "public-test-anon";
    const nowSec = Math.floor(Date.now() / 1000);
    const expiredJwt = makeFakeJwt({ iat: nowSec - 7200, exp: nowSec - 60 });
    const freshJwt = makeFakeJwt({ iat: nowSec - 5, exp: nowSec + 3600 });

    let refreshCalls = 0;
    const seenAuthHeaders: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        if (url.includes("/auth/v1/token?grant_type=refresh_token")) {
          refreshCalls += 1;
          await new Promise((r) => setTimeout(r, 25));
          return new Response(
            JSON.stringify({
              access_token: freshJwt,
              refresh_token: "rt-rotated-1",
              expires_in: 3600,
              user: { id: "u1", email: "user@example.invalid" },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        const headers = new Headers(init?.headers);
        seenAuthHeaders.push(headers.get("authorization") ?? "");
        return new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const cookieHeader = `setu_sb_access_token=${expiredJwt}; setu_sb_refresh_token=rt-coalesce-unique-1`;
    const [r1, r2, r3] = await Promise.all([
      proxyGet(
        new NextRequest("http://localhost:3000/api/v1/families", {
          headers: { cookie: cookieHeader },
        }),
        { params: Promise.resolve({ path: ["families"] }) },
      ),
      proxyGet(
        new NextRequest("http://localhost:3000/api/v1/me/profile", {
          headers: { cookie: cookieHeader },
        }),
        { params: Promise.resolve({ path: ["me", "profile"] }) },
      ),
      proxyGet(
        new NextRequest("http://localhost:3000/api/v1/documents", {
          headers: { cookie: cookieHeader },
        }),
        { params: Promise.resolve({ path: ["documents"] }) },
      ),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    expect(refreshCalls).toBe(1);
    expect(seenAuthHeaders).toEqual([
      `Bearer ${freshJwt}`,
      `Bearer ${freshJwt}`,
      `Bearer ${freshJwt}`,
    ]);
    expect(r1.cookies.get("setu_sb_access_token")?.value).toBe(freshJwt);
    expect(r1.cookies.get("setu_sb_refresh_token")?.value).toBe("rt-rotated-1");
  });

  it("waits briefly for slight future iat clock skew without triggering refresh", async () => {
    process.env.SUPABASE_URL = "https://setu-test.supabase.co";
    process.env.SUPABASE_ANON_KEY = "public-test-anon";
    const nowSec = Math.floor(Date.now() / 1000);
    const futureJwt = makeFakeJwt({ iat: nowSec + 1, exp: nowSec + 3600 });

    let forwardedAtSec = 0;
    let refreshCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes("/auth/v1/token")) {
          refreshCalls += 1;
          return new Response(null, { status: 401 });
        }
        forwardedAtSec = Date.now() / 1000;
        return new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );

    const res = await proxyGet(
      new NextRequest("http://localhost:3000/api/v1/families", {
        headers: { cookie: `setu_sb_access_token=${futureJwt}; setu_sb_refresh_token=rt-skew-unique-2` },
      }),
      { params: Promise.resolve({ path: ["families"] }) },
    );

    expect(res.status).toBe(200);
    expect(refreshCalls).toBe(0);
    expect(forwardedAtSec).toBeGreaterThanOrEqual(nowSec + 1);
  });

  it("clears cookies and returns 401 when refresh fails for an expired token", async () => {
    process.env.SUPABASE_URL = "https://setu-test.supabase.co";
    process.env.SUPABASE_ANON_KEY = "public-test-anon";
    const nowSec = Math.floor(Date.now() / 1000);
    const expiredJwt = makeFakeJwt({ iat: nowSec - 7200, exp: nowSec - 60 });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 })),
    );

    const res = await proxyGet(
      new NextRequest("http://localhost:3000/api/v1/families", {
        headers: { cookie: `setu_sb_access_token=${expiredJwt}; setu_sb_refresh_token=rt-dead-unique-3` },
      }),
      { params: Promise.resolve({ path: ["families"] }) },
    );

    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("AUTH_REQUIRED");
    expect(res.cookies.get("setu_sb_access_token")?.maxAge).toBe(0);
    expect(res.cookies.get("setu_sb_refresh_token")?.maxAge).toBe(0);
  });
});
