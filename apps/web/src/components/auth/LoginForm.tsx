"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { AlertCircle, ArrowRight, Loader2, Mail } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { AUTH_NOT_CONFIGURED_MESSAGE, AUTH_ROUTES } from "@/lib/auth/config";
import { firstZodFieldErrors, loginSchema } from "@/lib/auth/schemas";
import { AuthFooter } from "./AuthFooter";
import { AuthStatusMessage } from "./AuthStatusMessage";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { PasswordField } from "./PasswordField";

const ERROR_MESSAGES: Record<string, string> = {
  auth_not_configured: AUTH_NOT_CONFIGURED_MESSAGE,
  oauth_cancelled: "Google sign-in was cancelled. You can try again whenever you are ready.",
  oauth_state_mismatch: "We could not verify the sign-in session. Please try again.",
  oauth_exchange_failed: "Google sign-in could not be completed. Please try again.",
  missing_auth_code: "Missing authentication code from the provider. Please try again.",
  missing_pkce_verifier: "Sign-in session expired before completion. Please try again.",
  recovery_expired: "This password recovery link has expired or was already used. Please request a fresh link.",
  verification_failed: "This email verification link has expired or could not be confirmed. Please sign up again or request a new link.",
  auth_unavailable: "The authentication service could not be reached right now.",
  oauth_failed: "Google sign-in failed. Please try again or use your email address.",
};

interface LoginFormProps {
  authConfigured: boolean;
  nextPath: string;
  initialErrorCode?: string;
}

export function LoginForm({ authConfigured, nextPath, initialErrorCode }: LoginFormProps) {
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ tone: "error" | "info" | "success"; message: string } | null>(
    initialErrorCode && ERROR_MESSAGES[initialErrorCode]
      ? { tone: initialErrorCode === "auth_not_configured" ? "info" : "error", message: ERROR_MESSAGES[initialErrorCode] }
      : null,
  );
  const [submitting, setSubmitting] = useState(false);

  const validateSingle = (field: "email" | "password", nextEmail = email, nextPassword = password) => {
    const parsed = loginSchema.safeParse({ email: nextEmail, password: nextPassword });
    if (parsed.success) {
      setFieldErrors((prev) => {
        if (!prev[field]) return prev;
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
      return;
    }
    const errs = firstZodFieldErrors(parsed.error);
    setFieldErrors((prev) => ({
      ...prev,
      ...(errs[field] ? { [field]: errs[field] } : {}),
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setStatus(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const errs = firstZodFieldErrors(parsed.error);
      setFieldErrors(errs);
      if (errs.email) emailRef.current?.focus();
      else if (errs.password) passwordRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (data?.error?.fieldErrors) setFieldErrors(data.error.fieldErrors);
        setStatus({
          tone: data?.error?.code === "AUTH_NOT_CONFIGURED" ? "info" : "error",
          message: data?.error?.message || "We could not sign you in right now.",
        });
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setStatus({
        tone: "error",
        message: "Unable to reach the authentication service. Please check your connection.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-labelledby="login-heading" className="w-full">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center text-center"
      >
        <SetuEmblemMark className="mb-3 h-8 w-14 opacity-95 drop-shadow-[0_0_16px_rgba(244,214,154,0.4)]" />
        <h1
          id="login-heading"
          className="font-[family-name:var(--font-display)] text-[clamp(2.35rem,3.8vw,3.15rem)] font-medium italic leading-[1.06] text-[#F3E7D4]"
        >
          Welcome to Setu
        </h1>
        <p className="mt-2 text-[0.92rem] text-[#F3E7D4]/76">
          A little closer to the people who matter.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="mt-7"
      >
        <GoogleSignInButton
          nextPath={nextPath}
          configured={authConfigured}
          disabled={submitting}
          onUnconfigured={() => setStatus({ tone: "info", message: AUTH_NOT_CONFIGURED_MESSAGE })}
        />

        <div className="my-5 flex items-center gap-3 text-[0.78rem] text-[#F3E7D4]/64">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D6A45F]/32" aria-hidden="true" />
          <span>or</span>
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D6A45F]/32" aria-hidden="true" />
        </div>

        <form method="post" noValidate onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {status ? <AuthStatusMessage tone={status.tone} message={status.message} /> : null}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-email" className="sr-only">
              Email address
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6A45F]/82"
                aria-hidden="true"
              />
              <input
                ref={emailRef}
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="none"
                enterKeyHint="next"
                required
                disabled={submitting}
                value={email}
                onChange={(e) => {
                  const val = e.target.value;
                  setEmail(val);
                  if (fieldErrors.email) validateSingle("email", val, password);
                }}
                onBlur={() => {
                  if (email.trim()) validateSingle("email");
                }}
                placeholder="Enter your email"
                aria-invalid={fieldErrors.email ? "true" : "false"}
                aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                className={`min-h-12 w-full rounded-full border bg-[#0A192A]/58 pl-11 pr-4 text-[0.95rem] text-[#F3E7D4] placeholder:text-[#F3E7D4]/52 backdrop-blur-md transition-all duration-200 focus:bg-[#0D2136]/74 focus:outline-none ${
                  fieldErrors.email
                    ? "border-[#E3947E]/80 shadow-[0_0_0_1px_rgba(227,148,126,0.3)]"
                    : "border-[#D6A45F]/42 hover:border-[#D6A45F]/68 focus:border-[#F4D69A] focus:shadow-[0_0_24px_rgba(244,214,154,0.22)]"
                }`}
              />
            </div>
            {fieldErrors.email ? (
              <p id="login-email-error" className="flex items-center gap-1.5 pl-4 text-xs text-[#FFC9B8]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{fieldErrors.email}</span>
              </p>
            ) : null}
          </div>

          <PasswordField
            id="login-password"
            name="password"
            label="Password"
            placeholder="Enter your password"
            value={password}
            autoComplete="current-password"
            enterKeyHint="done"
            inputRef={passwordRef}
            error={fieldErrors.password}
            disabled={submitting}
            onChange={(val) => {
              setPassword(val);
              if (fieldErrors.password) validateSingle("password", email, val);
            }}
            onBlur={() => {
              if (password) validateSingle("password");
            }}
          />

          <div className="flex justify-end px-1">
            <Link
              href={AUTH_ROUTES.forgotPassword}
              className="text-[0.8rem] font-medium text-[#F3E7D4]/80 transition-colors hover:text-[#F4D69A] hover:underline underline-offset-4"
            >
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="group mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F4D69A] via-[#DFB26A] to-[#D19B52] px-6 text-[0.96rem] font-semibold text-[#18120B] shadow-[0_12px_36px_rgb(214_164_95_/_30%)] transition-all duration-200 hover:-translate-y-[1px] hover:shadow-[0_16px_44px_rgb(244_214_154_/_40%)] hover:brightness-[1.04] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
                <span>Signing in…</span>
              </>
            ) : (
              <>
                <span>Continue</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </>
            )}
          </button>
        </form>

        <p className="mt-5 text-center text-[0.84rem] text-[#F3E7D4]/76">
          New to Setu?{" "}
          <Link
            href={AUTH_ROUTES.signup}
            className="font-medium text-[#F4D69A] underline decoration-[#D6A45F]/55 underline-offset-4 transition-colors hover:text-[#FFF6DB] hover:decoration-[#F4D69A]"
          >
            Create an account
          </Link>
        </p>

        <AuthFooter />
      </motion.div>
    </section>
  );
}
