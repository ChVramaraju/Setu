import { NextResponse } from "next/server";
import {
  AUTH_COOKIES,
  AUTH_NOT_CONFIGURED_MESSAGE,
  AUTH_ROUTES,
  getRequestOrigin,
  getSupabaseAuthConfig,
} from "@/lib/auth/config";
import { firstZodFieldErrors, signupSchema } from "@/lib/auth/schemas";
import {
  authHeaders,
  createPkcePair,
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
  const { verifier, challenge } = createPkcePair();

  // GoTrue REST API reads `redirect_to` from the query string (not JSON body `email_redirect_to`).
  const signupUrl = new URL(`${cfg.url}/auth/v1/signup`);
  signupUrl.searchParams.set("redirect_to", redirectTo);

  try {
    const upstream = await fetch(signupUrl.toString(), {
      method: "POST",
      headers: authHeaders(cfg),
      body: JSON.stringify({
        email: parsed.data.email,
        password: parsed.data.password,
        data: { full_name: parsed.data.fullName },
        code_challenge: challenge,
        code_challenge_method: "s256",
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

    const res = NextResponse.json({
      user: extractUserSummary(data),
      needsEmailConfirmation: true,
      message: "Check your email to confirm your account before signing in.",
    });
    res.cookies.set(AUTH_COOKIES.pkceVerifier, verifier, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    res.cookies.set(AUTH_COOKIES.postAuthNext, AUTH_ROUTES.protectedEntry, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: { code: "AUTH_UNAVAILABLE", message: "Authentication service could not be reached right now." } },
      { status: 502 },
    );
  }
}
