import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_COOKIES, getSupabaseAuthConfig } from "@/lib/auth/config";
import { authHeaders, clearSessionCookies } from "@/lib/auth/supabase-rest";

export async function POST() {
  const cfg = getSupabaseAuthConfig();
  const store = await cookies();
  const token = store.get(AUTH_COOKIES.accessToken)?.value ?? "";

  if (cfg && token) {
    try {
      await fetch(`${cfg.url}/auth/v1/logout`, {
        method: "POST",
        headers: authHeaders(cfg, token),
        cache: "no-store",
      });
    } catch {
      // Clear local cookies even if upstream revoke fails
    }
  }

  const res = NextResponse.json({ signedOut: true });
  clearSessionCookies(res);
  return res;
}
