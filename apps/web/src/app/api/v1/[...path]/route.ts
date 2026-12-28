import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIES, getRequestOrigin, getSupabaseAuthConfig } from "@/lib/auth/config";
import {
  authHeaders,
  clearSessionCookies,
  parseSessionPayload,
  setSessionCookies,
  type SupabaseSessionTokens,
} from "@/lib/auth/supabase-rest";

export const dynamic = "force-dynamic";

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);
const PUBLIC_PATHS = new Set(["system/capabilities"]);

function getApiBaseUrl(): string {
  const raw = (
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://localhost:8000"
  ).trim();
  return raw.replace(/\/+$/, "");
}

function errorEnvelope(code: string, message: string, status: number, retryable = false): NextResponse {
  return NextResponse.json({ code, message, status, retryable }, { status });
}

function isSameOriginMutationAllowed(request: NextRequest): boolean {
  if (!MUTATING_METHODS.has(request.method)) return true;
  const originHeader = request.headers.get("origin");
  if (!originHeader) return true; // non-browser / server-to-server call without Origin header
  try {
    return new URL(originHeader).origin === getRequestOrigin(request);
  } catch {
    return false;
  }
}

async function refreshSessionTokens(refreshToken: string): Promise<SupabaseSessionTokens | null> {
  const cfg = getSupabaseAuthConfig();
  if (!cfg || !refreshToken) return null;
  try {
    const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: authHeaders(cfg),
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    return parseSessionPayload(await res.json());
  } catch {
    return null;
  }
}

async function proxyToFastApi(
  request: NextRequest,
  pathSegments: string[],
): Promise<NextResponse> {
  if (!isSameOriginMutationAllowed(request)) {
    return errorEnvelope("CSRF_ORIGIN_MISMATCH", "Cross-origin state change rejected.", 403);
  }

  const joined = pathSegments.join("/");
  if (!joined || joined.includes("..") || joined.includes("\\")) {
    return errorEnvelope("INVALID_PATH", "Invalid API proxy path.", 400);
  }

  const isPublic = request.method === "GET" && PUBLIC_PATHS.has(joined);
  let accessToken = request.cookies.get(AUTH_COOKIES.accessToken)?.value ?? "";
  const refreshToken = request.cookies.get(AUTH_COOKIES.refreshToken)?.value ?? "";
  let refreshed: SupabaseSessionTokens | null = null;

  if (!isPublic && !accessToken) {
    if (refreshToken) {
      refreshed = await refreshSessionTokens(refreshToken);
      accessToken = refreshed?.accessToken ?? "";
    }
    if (!accessToken) {
      const unauth = errorEnvelope("AUTH_REQUIRED", "Please sign in to continue.", 401);
      if (refreshToken) clearSessionCookies(unauth);
      return unauth;
    }
  }

  const upstreamUrl = `${getApiBaseUrl()}/api/v1/${joined}${request.nextUrl.search}`;
  const rawBody =
    request.method === "GET" || request.method === "HEAD"
      ? undefined
      : await request.arrayBuffer();

  const buildHeaders = (token: string): HeadersInit => {
    const headers: Record<string, string> = {
      Accept: request.headers.get("accept") || "application/json",
    };
    const contentType = request.headers.get("content-type");
    if (contentType) headers["Content-Type"] = contentType;
    const reqId = request.headers.get("x-request-id");
    if (reqId) headers["X-Request-ID"] = reqId;
    const idemKey = request.headers.get("idempotency-key");
    if (idemKey) headers["Idempotency-Key"] = idemKey;
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  };

  const forward = async (token: string): Promise<Response> =>
    fetch(upstreamUrl, {
      method: request.method,
      headers: buildHeaders(token),
      body: rawBody && rawBody.byteLength > 0 ? rawBody : undefined,
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]),
    });

  try {
    let upstream = await forward(accessToken);

    // Retry once after transparent HttpOnly refresh-token rotation on 401.
    if (!isPublic && upstream.status === 401 && refreshToken && !refreshed) {
      refreshed = await refreshSessionTokens(refreshToken);
      if (refreshed?.accessToken) {
        upstream = await forward(refreshed.accessToken);
      }
    }

    const resHeaders = new Headers();
    const ct = upstream.headers.get("content-type");
    if (ct) resHeaders.set("Content-Type", ct);
    const reqId = upstream.headers.get("x-request-id");
    if (reqId) resHeaders.set("X-Request-ID", reqId);
    resHeaders.set("Cache-Control", "no-store");

    const response = new NextResponse(await upstream.arrayBuffer(), {
      status: upstream.status,
      headers: resHeaders,
    });
    if (refreshed) {
      setSessionCookies(response, refreshed);
    } else if (upstream.status === 401 && !isPublic) {
      clearSessionCookies(response);
    }
    return response;
  } catch (err) {
    if (err instanceof DOMException && (err.name === "AbortError" || err.name === "TimeoutError")) {
      return errorEnvelope("API_TIMEOUT", "Backend API timed out. Please retry.", 504, true);
    }
    return errorEnvelope(
      "API_UNREACHABLE",
      "Setu backend API is not reachable right now.",
      502,
      true,
    );
  }
}

type RouteCtx = { params: Promise<{ path: string[] }> };

export async function GET(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxyToFastApi(req, path);
}
export async function POST(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxyToFastApi(req, path);
}
export async function PATCH(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxyToFastApi(req, path);
}
export async function PUT(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxyToFastApi(req, path);
}
export async function DELETE(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxyToFastApi(req, path);
}
