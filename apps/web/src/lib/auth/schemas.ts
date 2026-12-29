import { z } from "zod";

/**
 * Shared Zod validation schemas for Setu authentication forms and route handlers.
 * Allows international Unicode names per accessibility best practices.
 */

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .email("Enter an email address in the format you@example.com.");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

export const signupPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters for your password.")
  .max(128, "Password must be 128 characters or fewer.");

export const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Enter your full name.")
      .max(100, "Name must be 100 characters or fewer.")
      .refine((v) => /[\p{L}]/u.test(v), "Enter a name containing letters."),
    email: emailSchema,
    password: signupPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your password."),
    acceptedTerms: z.boolean().refine((v) => v === true, {
      message: "Please acknowledge the privacy and terms notice to continue.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: signupPasswordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  checks: {
    length: boolean;
    mixedCase: boolean;
    number: boolean;
    symbol: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    length: password.length >= 8,
    mixedCase: /[a-z]/.test(password) && /[A-Z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };

  if (!password) {
    return { score: 0, label: "", checks };
  }

  let score = 0;
  if (checks.length) score += 1;
  if (checks.mixedCase) score += 1;
  if (checks.number) score += 1;
  if (checks.symbol) score += 1;

  const labels = ["Very weak", "Weak", "Fair", "Strong", "Very strong"] as const;
  return {
    score: score as 0 | 1 | 2 | 3 | 4,
    label: labels[score],
    checks,
  };
}

export interface AuthErrorEnvelope {
  error: {
    code: string;
    message: string;
    fieldErrors?: Record<string, string>;
  };
}

export function firstZodFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
