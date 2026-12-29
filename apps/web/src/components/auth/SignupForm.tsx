"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { AlertCircle, ArrowRight, Loader2, Mail, User } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { AUTH_NOT_CONFIGURED_MESSAGE, AUTH_ROUTES } from "@/lib/auth/config";
import {
  evaluatePasswordStrength,
  firstZodFieldErrors,
  signupSchema,
} from "@/lib/auth/schemas";
import { AuthFooter } from "./AuthFooter";
import { AuthStatusMessage } from "./AuthStatusMessage";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { PasswordField } from "./PasswordField";

interface SignupFormProps {
  authConfigured: boolean;
  nextPath: string;
}

const STRENGTH_BAR_COLOR = [
  "bg-[#D6A45F]/20",
  "bg-[#D97C68]",
  "bg-[#C87958]",
  "bg-[#D6A45F]",
  "bg-[#F4D69A]",
] as const;

export function SignupForm({ authConfigured, nextPath }: SignupFormProps) {
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const confirmRef = useRef<HTMLInputElement | null>(null);
  const termsRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ tone: "error" | "info" | "success"; message: string } | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);

  const strength = evaluatePasswordStrength(password);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setStatus(null);

    const parsed = signupSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      acceptedTerms,
    });

    if (!parsed.success) {
      const errs = firstZodFieldErrors(parsed.error);
      setFieldErrors(errs);
      if (errs.fullName) nameRef.current?.focus();
      else if (errs.email) emailRef.current?.focus();
      else if (errs.password) passwordRef.current?.focus();
      else if (errs.confirmPassword) confirmRef.current?.focus();
      else if (errs.acceptedTerms) termsRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        if (data?.error?.fieldErrors) setFieldErrors(data.error.fieldErrors);
        setStatus({
          tone: data?.error?.code === "AUTH_NOT_CONFIGURED" ? "info" : "error",
          message: data?.error?.message || "We could not create your account right now.",
        });
        return;
      }

      if (data?.needsEmailConfirmation) {
        setStatus({
          tone: "success",
          message:
            data.message || "Check your email to confirm your account before signing in.",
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
    <section aria-labelledby="signup-heading" className="w-full">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center text-center"
      >
        <SetuEmblemMark className="mb-2.5 h-7 w-12 opacity-95 drop-shadow-[0_0_16px_rgba(244,214,154,0.4)]" />
        <h1
          id="signup-heading"
          className="text-balance font-[family-name:var(--font-display)] text-[clamp(1.95rem,3.1vw,2.6rem)] font-medium italic leading-[1.08] text-[#F3E7D4]"
        >
          Begin your family&rsquo;s Setu journey.
        </h1>
        <p className="mt-2 text-balance text-[0.88rem] text-[#F3E7D4]/76">
          Create your account and bring the people who matter a little closer.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="mt-5"
      >
        <GoogleSignInButton
          nextPath={nextPath}
          configured={authConfigured}
          disabled={submitting}
          onUnconfigured={() => setStatus({ tone: "info", message: AUTH_NOT_CONFIGURED_MESSAGE })}
        />

        <div className="my-4 flex items-center gap-3 text-[0.76rem] text-[#F3E7D4]/64">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D6A45F]/32" aria-hidden="true" />
          <span>or</span>
          <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D6A45F]/32" aria-hidden="true" />
        </div>

        <form method="post" noValidate onSubmit={handleSubmit} className="flex flex-col gap-3">
          {status ? <AuthStatusMessage tone={status.tone} message={status.message} /> : null}

          <div className="flex flex-col gap-1">
            <label htmlFor="signup-name" className="sr-only">
              Full name
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6A45F]/82"
                aria-hidden="true"
              />
              <input
                ref={nameRef}
                id="signup-name"
                name="fullName"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                required
                disabled={submitting}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  clearFieldError("fullName");
                }}
                placeholder="Full name"
                aria-invalid={fieldErrors.fullName ? "true" : "false"}
                aria-describedby={fieldErrors.fullName ? "signup-name-error" : undefined}
                className={`min-h-12 w-full rounded-full border bg-[#0A192A]/58 pl-11 pr-4 text-[0.95rem] text-[#F3E7D4] placeholder:text-[#F3E7D4]/52 backdrop-blur-md transition-all duration-200 focus:bg-[#0D2136]/74 focus:outline-none ${
                  fieldErrors.fullName
                    ? "border-[#E3947E]/80"
                    : "border-[#D6A45F]/42 hover:border-[#D6A45F]/68 focus:border-[#F4D69A] focus:shadow-[0_0_24px_rgba(244,214,154,0.22)]"
                }`}
              />
            </div>
            {fieldErrors.fullName ? (
              <p id="signup-name-error" className="flex items-center gap-1.5 pl-4 text-xs text-[#FFC9B8]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{fieldErrors.fullName}</span>
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="signup-email" className="sr-only">
              Email address
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6A45F]/82"
                aria-hidden="true"
              />
              <input
                ref={emailRef}
                id="signup-email"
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
                  setEmail(e.target.value);
                  clearFieldError("email");
                }}
                placeholder="Email address"
                aria-invalid={fieldErrors.email ? "true" : "false"}
                aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}
                className={`min-h-12 w-full rounded-full border bg-[#0A192A]/58 pl-11 pr-4 text-[0.95rem] text-[#F3E7D4] placeholder:text-[#F3E7D4]/52 backdrop-blur-md transition-all duration-200 focus:bg-[#0D2136]/74 focus:outline-none ${
                  fieldErrors.email
                    ? "border-[#E3947E]/80"
                    : "border-[#D6A45F]/42 hover:border-[#D6A45F]/68 focus:border-[#F4D69A] focus:shadow-[0_0_24px_rgba(244,214,154,0.22)]"
                }`}
              />
            </div>
            {fieldErrors.email ? (
              <p id="signup-email-error" className="flex items-center gap-1.5 pl-4 text-xs text-[#FFC9B8]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{fieldErrors.email}</span>
              </p>
            ) : null}
          </div>

          <PasswordField
            id="signup-password"
            name="password"
            label="Password"
            placeholder="Create password (min. 8 characters)"
            value={password}
            autoComplete="new-password"
            enterKeyHint="next"
            inputRef={passwordRef}
            describedById="signup-strength"
            error={fieldErrors.password}
            disabled={submitting}
            onChange={(val) => {
              setPassword(val);
              clearFieldError("password");
            }}
          />

          <div id="signup-strength" className="px-3" aria-live="polite">
            <div className="flex gap-1.5" aria-hidden="true">
              {[1, 2, 3, 4].map((slot) => (
                <span
                  key={slot}
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    strength.score >= slot ? STRENGTH_BAR_COLOR[strength.score] : "bg-[#D6A45F]/18"
                  }`}
                />
              ))}
            </div>
            {strength.label ? (
              <p className="mt-1 text-[0.7rem] text-[#F3E7D4]/68">
                Password strength: <span className="text-[#F4D69A]">{strength.label}</span>
              </p>
            ) : (
              <p className="mt-1 text-[0.7rem] text-[#F3E7D4]/52">
                Use 8+ characters with mixed case, numbers, or symbols.
              </p>
            )}
          </div>

          <PasswordField
            id="signup-confirm"
            name="confirmPassword"
            label="Confirm password"
            placeholder="Confirm password"
            value={confirmPassword}
            autoComplete="new-password"
            enterKeyHint="done"
            inputRef={confirmRef}
            error={fieldErrors.confirmPassword}
            disabled={submitting}
            onChange={(val) => {
              setConfirmPassword(val);
              clearFieldError("confirmPassword");
            }}
          />

          <div className="flex flex-col gap-1 px-1 pt-0.5">
            <label className="flex cursor-pointer items-start gap-2.5 text-[0.76rem] leading-snug text-[#F3E7D4]/76">
              <input
                ref={termsRef}
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked);
                  clearFieldError("acceptedTerms");
                }}
                aria-invalid={fieldErrors.acceptedTerms ? "true" : "false"}
                aria-describedby={fieldErrors.acceptedTerms ? "signup-terms-error" : undefined}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#D6A45F]"
              />
              <span>
                I understand Setu keeps family data private by default and agree to the preview
                terms and privacy principles.
              </span>
            </label>
            {fieldErrors.acceptedTerms ? (
              <p id="signup-terms-error" className="flex items-start gap-1.5 pl-6 text-xs leading-snug text-[#FFC9B8]">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{fieldErrors.acceptedTerms}</span>
              </p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="group mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F4D69A] via-[#DFB26A] to-[#D19B52] px-6 text-[0.95rem] font-semibold text-[#18120B] shadow-[0_12px_36px_rgb(214_164_95_/_30%)] transition-all duration-200 hover:-translate-y-[1px] hover:shadow-[0_16px_44px_rgb(244_214_154_/_40%)] hover:brightness-[1.04] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
                <span>Creating account…</span>
              </>
            ) : (
              <>
                <span>Create account</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </>
            )}
          </button>
        </form>

        <p className="mt-4 text-center text-[0.84rem] text-[#F3E7D4]/76">
          Already have an account?{" "}
          <Link
            href={AUTH_ROUTES.login}
            className="font-medium text-[#F4D69A] underline decoration-[#D6A45F]/55 underline-offset-4 transition-colors hover:text-[#FFF6DB]"
          >
            Sign in
          </Link>
        </p>

        <AuthFooter />
      </motion.div>
    </section>
  );
}
