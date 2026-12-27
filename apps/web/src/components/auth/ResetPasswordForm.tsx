"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { SetuEmblemMark } from "@/components/intro/SetuEmblemMark";
import { AUTH_ROUTES } from "@/lib/auth/config";
import {
  evaluatePasswordStrength,
  firstZodFieldErrors,
  resetPasswordSchema,
} from "@/lib/auth/schemas";
import { AuthFooter } from "./AuthFooter";
import { AuthStatusMessage } from "./AuthStatusMessage";
import { PasswordField } from "./PasswordField";

const BAR_COLORS = [
  "bg-[#D6A45F]/20",
  "bg-[#D97C68]",
  "bg-[#C87958]",
  "bg-[#D6A45F]",
  "bg-[#F4D69A]",
] as const;

export function ResetPasswordForm() {
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const confirmRef = useRef<HTMLInputElement | null>(null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ tone: "error" | "info" | "success"; message: string } | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);

  const strength = evaluatePasswordStrength(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setStatus(null);

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const errs = firstZodFieldErrors(parsed.error);
      setFieldErrors(errs);
      if (errs.password) passwordRef.current?.focus();
      else if (errs.confirmPassword) confirmRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setStatus({
          tone: data?.error?.code === "AUTH_NOT_CONFIGURED" ? "info" : "error",
          message:
            data?.error?.message ||
            "Open the recovery link sent to your email before choosing a new password.",
        });
        return;
      }

      setStatus({
        tone: "success",
        message: "Your password has been updated. You can now sign in with your new password.",
      });
      setPassword("");
      setConfirmPassword("");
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
    <section aria-labelledby="reset-heading" className="w-full">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center text-center"
      >
        <SetuEmblemMark className="mb-3 h-8 w-14 opacity-95 drop-shadow-[0_0_16px_rgba(244,214,154,0.4)]" />
        <h1
          id="reset-heading"
          className="text-balance font-[family-name:var(--font-display)] text-[clamp(2.1rem,3.4vw,2.85rem)] font-medium italic leading-[1.08] text-[#F3E7D4]"
        >
          Choose a new password.
        </h1>
        <p className="mt-2.5 text-balance text-[0.9rem] leading-relaxed text-[#F3E7D4]/76">
          Use your verified recovery session to secure your Setu account.
        </p>
      </motion.div>

      <motion.form
        method="post"
        noValidate
        onSubmit={handleSubmit}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="mt-7 flex flex-col gap-3.5"
      >
        {status ? <AuthStatusMessage tone={status.tone} message={status.message} /> : null}

        <PasswordField
          id="reset-password"
          name="password"
          label="New password"
          placeholder="New password (min. 8 characters)"
          value={password}
          autoComplete="new-password"
          enterKeyHint="next"
          inputRef={passwordRef}
          describedById="reset-strength"
          error={fieldErrors.password}
          disabled={submitting}
          onChange={(val) => {
            setPassword(val);
            if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: "" }));
          }}
        />

        <div id="reset-strength" className="px-3" aria-live="polite">
          <div className="flex gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((slot) => (
              <span
                key={slot}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  strength.score >= slot ? BAR_COLORS[strength.score] : "bg-[#D6A45F]/18"
                }`}
              />
            ))}
          </div>
          {strength.label ? (
            <p className="mt-1 text-[0.7rem] text-[#F3E7D4]/68">
              Password strength: <span className="text-[#F4D69A]">{strength.label}</span>
            </p>
          ) : null}
        </div>

        <PasswordField
          id="reset-confirm"
          name="confirmPassword"
          label="Confirm new password"
          placeholder="Confirm new password"
          value={confirmPassword}
          autoComplete="new-password"
          enterKeyHint="done"
          inputRef={confirmRef}
          error={fieldErrors.confirmPassword}
          disabled={submitting}
          onChange={(val) => {
            setConfirmPassword(val);
            if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: "" }));
          }}
        />

        <button
          type="submit"
          disabled={submitting}
          className="group mt-1 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F4D69A] via-[#DFB26A] to-[#D19B52] px-6 text-[0.95rem] font-semibold text-[#18120B] shadow-[0_12px_36px_rgb(214_164_95_/_30%)] transition-all duration-200 hover:-translate-y-[1px] hover:shadow-[0_16px_44px_rgb(244_214_154_/_40%)] disabled:cursor-not-allowed disabled:opacity-70 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
              <span>Updating password…</span>
            </>
          ) : (
            <>
              <span>Update password</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>

        <div className="mt-2 flex flex-wrap justify-center gap-4 text-[0.82rem]">
          <Link
            href={AUTH_ROUTES.forgotPassword}
            className="text-[#F3E7D4]/76 transition-colors hover:text-[#F4D69A]"
          >
            Request a new link
          </Link>
          <Link
            href={AUTH_ROUTES.login}
            className="inline-flex items-center gap-1.5 font-medium text-[#F4D69A] transition-colors hover:text-[#FFF6DB]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to login</span>
          </Link>
        </div>

        <AuthFooter />
      </motion.form>
    </section>
  );
}
