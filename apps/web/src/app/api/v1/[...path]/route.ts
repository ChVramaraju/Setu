import crypto from "crypto";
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

// Bounded clock-skew guard: Supabase UTC clock can run a few seconds ahead of a local
// dev clock, causing FastAPI PyJWT (leeway=0) to raise ImmatureSignatureError (401
// INVALID_TOKEN) on freshly issued OAuth/refresh tokens. Never used for auth trust!
const MAX_ACCEPTED_CLOCK_SKEW_SEC = 15;
const MAX_NOT_BEFORE_WAIT_MS = 10_000;
const REFRESH_COALESCE_TTL_MS = 5_000;

interface CachedRefresh {
  promise: Promise<SupabaseSessionTokens | null>;
  settledAt?: number;
  result?: SupabaseSessionTokens | null;
}

const refreshFlights = new Map<string, CachedRefresh>();
const recentlyRotatedHashes = new Map<string, number>();

function hashTokenKey(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function readJwtTimingClaims(token: string): { iat?: number; nbf?: number; exp?: number } | null {
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<
      string,
      unknown
    >;
    return {
      iat: typeof payload.iat === "number" && Number.isFinite(payload.iat) ? payload.iat : undefined,
      nbf: typeof payload.nbf === "number" && Number.isFinite(payload.nbf) ? payload.nbf : undefined,
      exp: typeof payload.exp === "number" && Number.isFinite(payload.exp) ? payload.exp : undefined,
    };
  } catch {
    return null;
  }
}

function isJwtExpired(token: string, bufferSec = 5): boolean {
  const claims = readJwtTimingClaims(token);
  if (!claims?.exp) return false;
  return claims.exp <= Math.floor(Date.now() / 1000) + bufferSec;
}

async function waitForTokenNotBefore(token: string, signal: AbortSignal): Promise<void> {
  const claims = readJwtTimingClaims(token);
  if (!claims) return;
  const notBefore = Math.max(claims.iat ?? 0, claims.nbf ?? 0);
  if (!notBefore) return;
  const skewSec = notBefore - Date.now() / 1000;
  if (skewSec <= 0 || skewSec > MAX_ACCEPTED_CLOCK_SKEW_SEC) return;

  const waitMs = Math.min(Math.ceil(skewSec * 1000) + 250, MAX_NOT_BEFORE_WAIT_MS);
  await new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, waitMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function pruneRefreshCaches(now: number): void {
  for (const [k, entry] of refreshFlights.entries()) {
    if (entry.settledAt && now - entry.settledAt > REFRESH_COALESCE_TTL_MS) {
      refreshFlights.delete(k);
    }
  }
  for (const [k, rotatedAt] of recentlyRotatedHashes.entries()) {
    if (now - rotatedAt > REFRESH_COALESCE_TTL_MS) {
      recentlyRotatedHashes.delete(k);
    }
  }
}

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

async function performRefreshRequest(refreshToken: string): Promise<SupabaseSessionTokens | null> {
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

async function refreshSessionTokensSingleFlight(
  refreshToken: string,
): Promise<SupabaseSessionTokens | null> {
  if (!refreshToken) return null;
  const now = Date.now();
  pruneRefreshCaches(now);
  const key = hashTokenKey(refreshToken);

  const existing = refreshFlights.get(key);
  if (existing) {
    return existing.promise;
  }

  const entry: CachedRefresh = {
    promise: performRefreshRequest(refreshToken).then((tokens) => {
      entry.settledAt = Date.now();
      entry.result = tokens;
      if (tokens) {
        recentlyRotatedHashes.set(key, entry.settledAt);
      } else {
        refreshFlights.delete(key);
      }
      return tokens;
    }),
  };
  refreshFlights.set(key, entry);
  return entry.promise;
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
  let refreshAttempted = false;

  if (!isPublic && (!accessToken || isJwtExpired(accessToken))) {
    if (refreshToken) {
      refreshAttempted = true;
      refreshed = await refreshSessionTokensSingleFlight(refreshToken);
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

  const forward = async (token: string): Promise<Response> => {
    if (!isPublic && token) {
      await waitForTokenNotBefore(token, request.signal);
    }
    return fetch(upstreamUrl, {
      method: request.method,
      headers: buildHeaders(token),
      body: rawBody && rawBody.byteLength > 0 ? rawBody : undefined,
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]),
    });
  };

  try {
    let upstream = await forward(accessToken);

    // Retry once after single-flight HttpOnly refresh-token rotation on 401.
    if (!isPublic && upstream.status === 401 && refreshToken && !refreshAttempted) {
      refreshAttempted = true;
      refreshed = await refreshSessionTokensSingleFlight(refreshToken);
      if (refreshed?.accessToken) {
        upstream = await forward(refreshed.accessToken);
      }
    }

    const resHeaders = new Headers();
    const ct = upstream.headers.get("content-type");
    if (ct) resHeaders.set("Content-Type", ct);
    const reqId = upstream.headers.get("x-request-id");
    if (reqId) resHeaders.set("X-Request-ID", reqId);
    for (const h of ["x-setu-provider", "x-setu-speaker", "x-setu-language"]) {
      const val = upstream.headers.get(h);
      if (val) resHeaders.set(h, val);
    }
    resHeaders.set("Cache-Control", "no-store");

    const isStreaming =
      Boolean(ct && (ct.includes("text/event-stream") || ct.includes("audio/mpeg"))) &&
      Boolean(upstream.body);
    if (isStreaming) {
      resHeaders.set("X-Accel-Buffering", "no");
    }

    const response = isStreaming
      ? new NextResponse(upstream.body, {
          status: upstream.status,
          headers: resHeaders,
        })
      : new NextResponse(await upstream.arrayBuffer(), {
          status: upstream.status,
          headers: resHeaders,
        });
    if (refreshed) {
      setSessionCookies(response, refreshed);
    } else if (upstream.status === 401 && !isPublic) {
      const tokenWasRotatedBySibling =
        Boolean(refreshToken) && recentlyRotatedHashes.has(hashTokenKey(refreshToken));
      if (!tokenWasRotatedBySibling) {
        clearSessionCookies(response);
      }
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
