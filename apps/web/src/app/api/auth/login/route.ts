import { NextResponse } from "next/server";
import { AUTH_NOT_CONFIGURED_MESSAGE, getSupabaseAuthConfig } from "@/lib/auth/config";
import { firstZodFieldErrors, loginSchema } from "@/lib/auth/schemas";
import {
  authHeaders,
  extractSupabaseErrorMessage,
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

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check your email and password.",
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

  try {
    const upstream = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: authHeaders(cfg),
      body: JSON.stringify({
        email: parsed.data.email,
        password: parsed.data.password,
      }),
      cache: "no-store",
    });

    const data = await upstream.json().catch(() => null);
    if (!upstream.ok) {
      const safeMsg = extractSupabaseErrorMessage(
        data,
        "We could not sign you in with those credentials.",
      );
      return NextResponse.json(
        { error: { code: "AUTH_FAILED", message: safeMsg } },
        { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502 },
      );
    }

    const session = parseSessionPayload(data);
    if (!session) {
      return NextResponse.json(
        { error: { code: "INVALID_SESSION", message: "Authentication provider returned an incomplete session." } },
        { status: 502 },
      );
    }

    const res = NextResponse.json({ user: session.user });
    setSessionCookies(res, session);
    return res;
  } catch {
    return NextResponse.json(
      { error: { code: "AUTH_UNAVAILABLE", message: "Authentication service could not be reached right now." } },
      { status: 502 },
    );
  }
}
