import { NextResponse } from "next/server";
import {
  AUTH_COOKIES,
  AUTH_NOT_CONFIGURED_MESSAGE,
  AUTH_ROUTES,
  getRequestOrigin,
  getSupabaseAuthConfig,
  sanitizeNextPath,
} from "@/lib/auth/config";
import { createOAuthState, createPkcePair } from "@/lib/auth/supabase-rest";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const nextPath = sanitizeNextPath(url.searchParams.get("next"), AUTH_ROUTES.protectedEntry);
  const cfg = getSupabaseAuthConfig();

  if (!cfg) {
    if (request.headers.get("accept")?.includes("application/json")) {
      return NextResponse.json(
        { error: { code: "AUTH_NOT_CONFIGURED", message: AUTH_NOT_CONFIGURED_MESSAGE } },
        { status: 503 },
      );
    }
    const loginUrl = new URL(AUTH_ROUTES.login, getRequestOrigin(request));
    loginUrl.searchParams.set("error", "auth_not_configured");
    loginUrl.searchParams.set("next", nextPath);
    return NextResponse.redirect(loginUrl);
  }

  const origin = getRequestOrigin(request);
  const { verifier, challenge } = createPkcePair();
  const state = createOAuthState();

  const callbackUrl = new URL(AUTH_ROUTES.callback, origin);
  callbackUrl.searchParams.set("next", nextPath);
  callbackUrl.searchParams.set("state", state);

  const authorize = new URL(`${cfg.url}/auth/v1/authorize`);
  authorize.searchParams.set("provider", "google");
  authorize.searchParams.set("redirect_to", callbackUrl.toString());
  authorize.searchParams.set("code_challenge", challenge);
  authorize.searchParams.set("code_challenge_method", "s256");

  const res = NextResponse.redirect(authorize);
  const opts = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  };
  res.cookies.set(AUTH_COOKIES.pkceVerifier, verifier, opts);
  res.cookies.set(AUTH_COOKIES.oauthState, state, opts);
  res.cookies.set(AUTH_COOKIES.postAuthNext, nextPath, opts);
  return res;
}
