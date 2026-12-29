import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  AUTH_COOKIES,
  AUTH_ROUTES,
  getRequestOrigin,
  getSupabaseAuthConfig,
  sanitizeNextPath,
} from "@/lib/auth/config";
import {
  authHeaders,
  clearPkceCookies,
  parseSessionPayload,
  setSessionCookies,
} from "@/lib/auth/supabase-rest";

const ALLOWED_OTP_TYPES = new Set(["signup", "recovery", "email", "invite", "magiclink", "email_change"]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = getRequestOrigin(request);
  const store = await cookies();

  const storedNext = store.get(AUTH_COOKIES.postAuthNext)?.value;
  const nextPath = sanitizeNextPath(url.searchParams.get("next") ?? storedNext, AUTH_ROUTES.protectedEntry);

  const redirectWithError = (code: string) => {
    const errUrl = new URL(AUTH_ROUTES.login, origin);
    errUrl.searchParams.set("error", code);
    errUrl.searchParams.set("next", nextPath);
    const res = NextResponse.redirect(errUrl);
    clearPkceCookies(res);
    return res;
  };

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectWithError(oauthError === "access_denied" ? "oauth_cancelled" : "oauth_failed");
  }

  const cfg = getSupabaseAuthConfig();
  if (!cfg) {
    return redirectWithError("auth_not_configured");
  }

  // Handle cross-device email confirmation / recovery links using `token_hash` + `type`.
  const tokenHash = url.searchParams.get("token_hash");
  const otpType = url.searchParams.get("type") ?? "";
  if (tokenHash && ALLOWED_OTP_TYPES.has(otpType)) {
    try {
      const upstream = await fetch(`${cfg.url}/auth/v1/verify`, {
        method: "POST",
        headers: authHeaders(cfg),
        body: JSON.stringify({ token_hash: tokenHash, type: otpType }),
        cache: "no-store",
      });
      const data = await upstream.json().catch(() => null);
      const session = upstream.ok ? parseSessionPayload(data) : null;
      if (!session) {
        return redirectWithError(otpType === "recovery" ? "recovery_expired" : "verification_failed");
      }
      const dest = otpType === "recovery" ? AUTH_ROUTES.resetPassword : nextPath;
      const res = NextResponse.redirect(new URL(dest, origin));
      clearPkceCookies(res);
      setSessionCookies(res, session);
      return res;
    } catch {
      return redirectWithError("auth_unavailable");
    }
  }

  // Handle standard PKCE callback (OAuth Google, email confirmation, or recovery).
  const code = url.searchParams.get("code");
  const verifier = store.get(AUTH_COOKIES.pkceVerifier)?.value ?? "";
  const returnedState = url.searchParams.get("state");
  const expectedState = store.get(AUTH_COOKIES.oauthState)?.value;

  if (expectedState && returnedState !== expectedState) {
    return redirectWithError("oauth_state_mismatch");
  }

  if (!code) {
    return redirectWithError("missing_auth_code");
  }

  if (!verifier) {
    return redirectWithError("missing_pkce_verifier");
  }

  try {
    const upstream = await fetch(`${cfg.url}/auth/v1/token?grant_type=pkce`, {
      method: "POST",
      headers: authHeaders(cfg),
      body: JSON.stringify({
        auth_code: code,
        code_verifier: verifier,
      }),
      cache: "no-store",
    });

    const data = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      return redirectWithError("oauth_exchange_failed");
    }

    const session = parseSessionPayload(data);
    if (!session) {
      return redirectWithError("oauth_exchange_failed");
    }

    const res = NextResponse.redirect(new URL(nextPath, origin));
    clearPkceCookies(res);
    setSessionCookies(res, session);
    return res;
  } catch {
    return redirectWithError("auth_unavailable");
  }
}
