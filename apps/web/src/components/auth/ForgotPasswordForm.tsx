"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { AlertCircle, ArrowLeft, ArrowRight, Loader2, Mail } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { AUTH_ROUTES } from "@/lib/auth/config";
import { firstZodFieldErrors, forgotPasswordSchema } from "@/lib/auth/schemas";
import { AuthFooter } from "./AuthFooter";
import { AuthStatusMessage } from "./AuthStatusMessage";

export function ForgotPasswordForm() {
  const emailRef = useRef<HTMLInputElement | null>(null);
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ tone: "error" | "info" | "success"; message: string } | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setStatus(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setFieldErrors(firstZodFieldErrors(parsed.error));
      emailRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setStatus({
          tone: data?.error?.code === "AUTH_NOT_CONFIGURED" ? "info" : "error",
          message: data?.error?.message || "We could not request a recovery link right now.",
        });
        return;
      }

      setStatus({
        tone: "success",
        message:
          data?.message ||
          "If an account matches that email address, your authentication provider has accepted the recovery request.",
      });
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
    <section aria-labelledby="forgot-heading" className="w-full">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center text-center"
      >
        <SetuEmblemMark className="mb-3 h-8 w-14 opacity-95 drop-shadow-[0_0_16px_rgba(244,214,154,0.4)]" />
        <h1
          id="forgot-heading"
          className="text-balance font-[family-name:var(--font-display)] text-[clamp(2.15rem,3.4vw,2.85rem)] font-medium italic leading-[1.08] text-[#F3E7D4]"
        >
          Let&rsquo;s get you back to Setu.
        </h1>
        <p className="mt-2.5 text-balance text-[0.9rem] leading-relaxed text-[#F3E7D4]/76">
          Enter your registered email address and we&rsquo;ll help you regain access to your
          account.
        </p>
      </motion.div>

      <motion.form
        method="post"
        noValidate
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="mt-7 flex flex-col gap-4"
      >
        {status ? <AuthStatusMessage tone={status.tone} message={status.message} /> : null}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="forgot-email" className="sr-only">
            Email address
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D6A45F]/82"
              aria-hidden="true"
            />
            <input
              ref={emailRef}
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              enterKeyHint="done"
              required
              disabled={submitting}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors({});
              }}
              placeholder="Enter your registered email"
              aria-invalid={fieldErrors.email ? "true" : "false"}
              aria-describedby={fieldErrors.email ? "forgot-email-error" : undefined}
              className={`min-h-12 w-full rounded-full border bg-[#0A192A]/58 pl-11 pr-4 text-[0.95rem] text-[#F3E7D4] placeholder:text-[#F3E7D4]/52 backdrop-blur-md transition-all duration-200 focus:bg-[#0D2136]/74 focus:outline-none ${
                fieldErrors.email
                  ? "border-[#E3947E]/80"
                  : "border-[#D6A45F]/42 hover:border-[#D6A45F]/68 focus:border-[#F4D69A] focus:shadow-[0_0_24px_rgba(244,214,154,0.22)]"
              }`}
            />
          </div>
          {fieldErrors.email ? (
            <p id="forgot-email-error" className="flex items-center gap-1.5 pl-4 text-xs text-[#FFC9B8]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{fieldErrors.email}</span>
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="group flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F4D69A] via-[#DFB26A] to-[#D19B52] px-6 text-[0.95rem] font-semibold text-[#18120B] shadow-[0_12px_36px_rgb(214_164_95_/_30%)] transition-all duration-200 hover:-translate-y-[1px] hover:shadow-[0_16px_44px_rgb(244_214_154_/_40%)] hover:brightness-[1.04] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
              <span>Sending request…</span>
            </>
          ) : (
            <>
              <span>Send recovery link</span>
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </>
          )}
        </button>

        <div className="mt-2 flex justify-center">
          <Link
            href={AUTH_ROUTES.login}
            className="inline-flex min-h-10 items-center gap-1.5 text-[0.84rem] font-medium text-[#F4D69A] transition-colors hover:text-[#FFF6DB]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return to login</span>
          </Link>
        </div>

        <AuthFooter />
      </motion.form>
    </section>
  );
}
