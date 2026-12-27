import { NextResponse } from "next/server";
import {
  AUTH_NOT_CONFIGURED_MESSAGE,
  AUTH_ROUTES,
  getRequestOrigin,
  getSupabaseAuthConfig,
} from "@/lib/auth/config";
import { firstZodFieldErrors, forgotPasswordSchema } from "@/lib/auth/schemas";
import { authHeaders, extractSupabaseErrorMessage } from "@/lib/auth/supabase-rest";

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

  const parsed = forgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Enter a valid email address.",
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
  const redirectTo = `${origin}${AUTH_ROUTES.callback}?next=${encodeURIComponent(AUTH_ROUTES.resetPassword)}`;

  try {
    const upstream = await fetch(`${cfg.url}/auth/v1/recover`, {
      method: "POST",
      headers: authHeaders(cfg),
      body: JSON.stringify({
        email: parsed.data.email,
        redirect_to: redirectTo,
      }),
      cache: "no-store",
    });

    if (!upstream.ok) {
      const data = await upstream.json().catch(() => null);
      const safeMsg = extractSupabaseErrorMessage(
        data,
        "We could not request a recovery link right now.",
      );
      return NextResponse.json(
        { error: { code: "RECOVERY_FAILED", message: safeMsg } },
        { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502 },
      );
    }

    return NextResponse.json({
      sent: true,
      message:
        "If an account matches that email address, your authentication provider has accepted the recovery request.",
    });
  } catch {
    return NextResponse.json(
      { error: { code: "AUTH_UNAVAILABLE", message: "Authentication service could not be reached right now." } },
      { status: 502 },
    );
  }
}
