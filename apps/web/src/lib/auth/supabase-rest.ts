import crypto from "crypto";
import type { NextResponse } from "next/server";
import { AUTH_COOKIES, type SupabaseAuthConfig } from "./config";

/**
 * Minimal, zero-dependency server-side Supabase GoTrue REST API adapter.
 * Uses only the public anon key (NEVER service-role key) from server env vars,
 * stores sessions inside HttpOnly SameSite=Lax cookies, and never logs secrets.
 */

export interface AuthUserSummary {
  id: string;
  email: string;
  fullName: string | null;
}

export interface SupabaseSessionTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUserSummary | null;
}

function toBase64Url(buffer: Buffer): string {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = toBase64Url(crypto.randomBytes(32));
  const challenge = toBase64Url(crypto.createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

export function createOAuthState(): string {
  return toBase64Url(crypto.randomBytes(18));
}

export function extractUserSummary(raw: unknown): AuthUserSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "string" || typeof obj.email !== "string") return null;
  const meta =
    obj.user_metadata && typeof obj.user_metadata === "object"
      ? (obj.user_metadata as Record<string, unknown>)
      : null;
  const nameRaw = meta?.full_name ?? meta?.name;
  return {
    id: obj.id,
    email: obj.email,
    fullName: typeof nameRaw === "string" && nameRaw.trim() ? nameRaw.trim() : null,
  };
}

export function extractSupabaseErrorMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const obj = payload as Record<string, unknown>;
  for (const key of ["error_description", "msg", "message", "error"]) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return fallback;
}

export function authHeaders(cfg: SupabaseAuthConfig, bearer?: string): HeadersInit {
  const headers: Record<string, string> = {
    apikey: cfg.anonKey,
    "Content-Type": "application/json",
  };
  if (bearer) {
    headers.Authorization = `Bearer ${bearer}`;
  }
  return headers;
}

const isProd = () => process.env.NODE_ENV === "production";

export function setSessionCookies(res: NextResponse, tokens: SupabaseSessionTokens): void {
  const common = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProd(),
    path: "/",
  };
  res.cookies.set(AUTH_COOKIES.accessToken, tokens.accessToken, {
    ...common,
    maxAge: Math.max(60, tokens.expiresIn || 3600),
  });
  if (tokens.refreshToken) {
    res.cookies.set(AUTH_COOKIES.refreshToken, tokens.refreshToken, {
      ...common,
      maxAge: 60 * 60 * 24 * 30,
    });
  }
}

export function clearSessionCookies(res: NextResponse): void {
  const opts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProd(),
    path: "/",
    maxAge: 0,
  };
  res.cookies.set(AUTH_COOKIES.accessToken, "", opts);
  res.cookies.set(AUTH_COOKIES.refreshToken, "", opts);
}

export function clearPkceCookies(res: NextResponse): void {
  const opts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isProd(),
    path: "/",
    maxAge: 0,
  };
  res.cookies.set(AUTH_COOKIES.pkceVerifier, "", opts);
  res.cookies.set(AUTH_COOKIES.oauthState, "", opts);
  res.cookies.set(AUTH_COOKIES.postAuthNext, "", opts);
}

export async function verifyAccessTokenWithSupabase(
  cfg: SupabaseAuthConfig,
  accessToken: string,
): Promise<AuthUserSummary | null> {
  if (!accessToken) return null;
  try {
    const res = await fetch(`${cfg.url}/auth/v1/user`, {
      method: "GET",
      headers: authHeaders(cfg, accessToken),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    return extractUserSummary(data);
  } catch {
    return null;
  }
}

export function parseSessionPayload(payload: unknown): SupabaseSessionTokens | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  if (typeof obj.access_token !== "string" || !obj.access_token) return null;
  return {
    accessToken: obj.access_token,
    refreshToken: typeof obj.refresh_token === "string" ? obj.refresh_token : "",
    expiresIn: typeof obj.expires_in === "number" ? obj.expires_in : 3600,
    user: extractUserSummary(obj.user),
  };
}
