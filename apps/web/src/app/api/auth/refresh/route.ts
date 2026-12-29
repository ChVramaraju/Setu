import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_COOKIES, AUTH_NOT_CONFIGURED_MESSAGE, getSupabaseAuthConfig } from "@/lib/auth/config";
import { authHeaders, clearSessionCookies, parseSessionPayload, setSessionCookies } from "@/lib/auth/supabase-rest";

export async function POST() {
  const cfg = getSupabaseAuthConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: { code: "AUTH_NOT_CONFIGURED", message: AUTH_NOT_CONFIGURED_MESSAGE } },
      { status: 503 },
    );
  }

  const store = await cookies();
  const refreshToken = store.get(AUTH_COOKIES.refreshToken)?.value ?? "";
  if (!refreshToken) {
    return NextResponse.json(
      { error: { code: "NO_REFRESH_TOKEN", message: "No active session to refresh." } },
      { status: 401 },
    );
  }

  try {
    const upstream = await fetch(`${cfg.url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: authHeaders(cfg),
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    const data = await upstream.json().catch(() => null);
    const session = upstream.ok ? parseSessionPayload(data) : null;
    if (!session) {
      const res = NextResponse.json(
        { error: { code: "REFRESH_FAILED", message: "Session expired. Please sign in again." } },
        { status: 401 },
      );
      clearSessionCookies(res);
      return res;
    }

    const res = NextResponse.json({ refreshed: true, user: session.user });
    setSessionCookies(res, session);
    return res;
  } catch {
    return NextResponse.json(
      { error: { code: "AUTH_UNAVAILABLE", message: "Authentication service could not be reached right now." } },
      { status: 502 },
    );
  }
}
