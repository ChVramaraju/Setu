import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  AUTH_COOKIES,
  AUTH_NOT_CONFIGURED_MESSAGE,
  getSupabaseAuthConfig,
} from "@/lib/auth/config";
import { firstZodFieldErrors, resetPasswordSchema } from "@/lib/auth/schemas";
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

  const parsed = resetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Please review your new password.",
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

  const store = await cookies();
  const token = store.get(AUTH_COOKIES.accessToken)?.value ?? "";
  if (!token) {
    return NextResponse.json(
      {
        error: {
          code: "RECOVERY_SESSION_REQUIRED",
          message: "Open the recovery link sent to your email before choosing a new password.",
        },
      },
      { status: 401 },
    );
  }

  try {
    const upstream = await fetch(`${cfg.url}/auth/v1/user`, {
      method: "PUT",
      headers: authHeaders(cfg, token),
      body: JSON.stringify({ password: parsed.data.password }),
      cache: "no-store",
    });

    if (!upstream.ok) {
      const data = await upstream.json().catch(() => null);
      const safeMsg = extractSupabaseErrorMessage(
        data,
        "We could not update your password. Request a fresh recovery link and try again.",
      );
      return NextResponse.json(
        { error: { code: "RESET_FAILED", message: safeMsg } },
        { status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502 },
      );
    }

    return NextResponse.json({ updated: true, message: "Your password has been updated." });
  } catch {
    return NextResponse.json(
      { error: { code: "AUTH_UNAVAILABLE", message: "Authentication service could not be reached right now." } },
      { status: 502 },
    );
  }
}
