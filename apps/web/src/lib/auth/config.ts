/**
 * Setu Authentication Configuration (Server-side only for env values)
 *
 * Uses the repository's documented Supabase Auth env contract (`.env.example` &
 * `supabase/config.toml`). Never exposes service-role keys or secrets to clients.
 */

export const AUTH_ROUTES = {
  login: "/login",
  signup: "/signup",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  callback: "/auth/callback",
  protectedEntry: "/enter",
  landing: "/landing",
  intro: "/",
} as const;

export const AUTH_COOKIES = {
  accessToken: "setu_sb_access_token",
  refreshToken: "setu_sb_refresh_token",
  pkceVerifier: "setu_pkce_verifier",
  oauthState: "setu_oauth_state",
  postAuthNext: "setu_post_auth_next",
} as const;

export interface SupabaseAuthConfig {
  url: string;
  anonKey: string;
}

export function getSupabaseAuthConfig(): SupabaseAuthConfig | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const anonKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!url || !anonKey) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return { url: parsed.origin + parsed.pathname.replace(/\/+$/, ""), anonKey };
  } catch {
    return null;
  }
}

export function isSupabaseAuthConfigured(): boolean {
  return getSupabaseAuthConfig() !== null;
}

/**
 * Prevents open-redirect vulnerabilities on `next` / `redirectTo` query params.
 * Allows strictly same-origin relative paths beginning with a single `/`.
 */
export function sanitizeNextPath(raw: string | null | undefined, fallback: string = AUTH_ROUTES.protectedEntry): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  if (trimmed.startsWith("/api/")) return fallback;
  return trimmed;
}

export function getRequestOrigin(request: Request): string {
  const configured = (process.env.WEB_APP_URL || "").trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fall through to request origin
    }
  }
  return new URL(request.url).origin;
}

export const AUTH_NOT_CONFIGURED_MESSAGE =
  "Authentication is not configured in this local environment yet. Add SUPABASE_URL and SUPABASE_ANON_KEY (and enable the Google provider in Supabase Auth) to sign in.";
