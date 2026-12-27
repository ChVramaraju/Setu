import { NextResponse } from "next/server";
import {
  AUTH_NOT_CONFIGURED_MESSAGE,
  AUTH_ROUTES,
  getRequestOrigin,
  getSupabaseAuthConfig,
} from "@/lib/auth/config";
import { firstZodFieldErrors, signupSchema } from "@/lib/auth/schemas";
import {
  authHeaders,
  extractSupabaseErrorMessage,
  extractUserSummary,
  parseSessionPayload,
  setSessionCookies,
} from "@/lib/auth/supabase-rest";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_JSON", message: "Invalid request payload." } },
      { status: 400 },
    );
  }

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Please review the highlighted fields.",
          fieldErrors: firstZodFieldErrors(parsed.error),
        },
      },
      { status: 400 },
    );
  }

  const cfg = getSupabaseAuthConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: { code: "AUTH_NOT_CONFIGURED", message: AUTH_NOT_CONFIGURED_MESSAGE } },
      { status: 503 },
    );
  }

  const origin = getRequestOrigin(request);
  const redirectTo = `${origin}${AUTH_ROUTES.callback}?next=${encodeURIComponent(AUTH_ROUTES.protectedEntry)}`;

  try {
    const upstream = await fetch(`${cfg.url}/auth/v1/signup`, {
      method: "POST",
      headers: authHeaders(cfg),
      body: JSON.stringify({
        email: parsed.data.email,
        password: parsed.data.password,
        data: { full_name: parsed.data.fullName },
        email_redirect_to: redirectTo,
      }),
      cache: "no-store",
    });

    const data = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const safeMsg = extractSupabaseErrorMessage(
        data,
        "We could not create your account right now.",
      );
      return NextResponse.json(
        { error: { code: "SIGNUP_FAILED", message: safeMsg } },
        { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502 },
      );
    }

    const session = parseSessionPayload(data);
    if (session) {
      const res = NextResponse.json({
        user: session.user,
        needsEmailConfirmation: false,
      });
      setSessionCookies(res, session);
      return res;
    }

    return NextResponse.json({
      user: extractUserSummary(data),
      needsEmailConfirmation: true,
      message: "Check your email to confirm your account before signing in.",
    });
  } catch {
    return NextResponse.json(
      { error: { code: "AUTH_UNAVAILABLE", message: "Authentication service could not be reached right now." } },
      { status: 502 },
    );
  }
}
