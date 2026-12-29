import { cookies } from "next/headers";
import { AUTH_COOKIES, getSupabaseAuthConfig } from "./config";
import { verifyAccessTokenWithSupabase, type AuthUserSummary } from "./supabase-rest";

export interface ServerSessionState {
  configured: boolean;
  authenticated: boolean;
  user: AuthUserSummary | null;
}

/**
 * Verifies the user's session server-side against Supabase Auth `/auth/v1/user`.
 * Never trusts cookie presence alone and never reads secrets into client bundles.
 */
export async function getServerSession(): Promise<ServerSessionState> {
  const cfg = getSupabaseAuthConfig();
  if (!cfg) {
    return { configured: false, authenticated: false, user: null };
  }

  const store = await cookies();
  const token = store.get(AUTH_COOKIES.accessToken)?.value ?? "";
  if (!token) {
    return { configured: true, authenticated: false, user: null };
  }

  const user = await verifyAccessTokenWithSupabase(cfg, token);
  if (!user) {
    return { configured: true, authenticated: false, user: null };
  }

  return { configured: true, authenticated: true, user };
}
