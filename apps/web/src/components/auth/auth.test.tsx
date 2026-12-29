import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { sanitizeNextPath } from "../../lib/auth/config";
import { evaluatePasswordStrength, loginSchema, signupSchema } from "../../lib/auth/schemas";
import { ForgotPasswordForm } from "./ForgotPasswordForm";
import { LoginForm } from "./LoginForm";
import { SignupForm } from "./SignupForm";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("Setu authentication helpers & validation", () => {
  it("prevents open redirects in sanitizeNextPath", () => {
    expect(sanitizeNextPath("/enter")).toBe("/enter");
    expect(sanitizeNextPath("/reset-password")).toBe("/reset-password");
    expect(sanitizeNextPath("https://evil.example")).toBe("/enter");
    expect(sanitizeNextPath("//evil.example")).toBe("/enter");
    expect(sanitizeNextPath("/api/auth/logout")).toBe("/enter");
  });

  it("validates login and signup schemas including Unicode names", () => {
    expect(loginSchema.safeParse({ email: "bad", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "asha@example.com", password: "secret" }).success).toBe(true);

    expect(
      signupSchema.safeParse({
        fullName: "అమ్మమ్మ గారు",
        email: "amma@example.com",
        password: "StrongPassword1!",
        confirmPassword: "StrongPassword1!",
        acceptedTerms: true,
      }).success,
    ).toBe(true);

    expect(
      signupSchema.safeParse({
        fullName: "Ravi",
        email: "ravi@example.com",
        password: "Password1!",
        confirmPassword: "DifferentPassword1!",
        acceptedTerms: true,
      }).success,
    ).toBe(false);
  });

  it("evaluates password strength monotonically", () => {
    expect(evaluatePasswordStrength("").score).toBe(0);
    expect(evaluatePasswordStrength("abc").score).toBe(0);
    expect(evaluatePasswordStrength("abcdefgh").score).toBe(1);
    expect(evaluatePasswordStrength("Abcdefg1!").score).toBe(4);
  });
});

describe("Setu authentication UI flows", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders login controls in approved order with password toggle and unconfigured notice", () => {
    render(<LoginForm authConfigured={false} nextPath="/enter" />);

    expect(screen.getByRole("heading", { name: "Welcome to Setu" })).toBeTruthy();
    const googleBtn = screen.getByRole("button", { name: /Continue with Google/i });
    const emailInput = screen.getByLabelText("Email address");
    const passwordInput = screen.getByLabelText("Password") as HTMLInputElement;
    const toggleBtn = screen.getByRole("button", { name: "Show password" });

    expect(emailInput.getAttribute("autocomplete")).toBe("username");
    expect(passwordInput.getAttribute("autocomplete")).toBe("current-password");
    expect(passwordInput.type).toBe("password");

    fireEvent.click(toggleBtn);
    expect(passwordInput.type).toBe("text");
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("true");

    // Clicking Google when env vars are missing shows an honest unconfigured message (never fakes sign-in)
    fireEvent.click(googleBtn);
    expect(screen.getByText(/SUPABASE_URL and SUPABASE_ANON_KEY/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Forgot password\?/i }).getAttribute("href")).toBe(
      "/forgot-password",
    );
    expect(screen.getByRole("link", { name: /Create an account/i }).getAttribute("href")).toBe(
      "/signup",
    );
  });

  it("shows password strength feedback and accessible validation on signup", () => {
    render(<SignupForm authConfigured={false} nextPath="/enter" />);
    expect(screen.getByRole("heading", { name: /Begin your family’s Setu journey/i })).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "WarmFamily26!" } });
    expect(screen.getByText(/Very strong/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Create account/i }));
    expect(screen.getByText(/Enter your full name\./i)).toBeTruthy();
  });

  it("validates forgot-password email input honestly before requesting recovery", () => {
    render(<ForgotPasswordForm />);
    expect(screen.getByRole("heading", { name: /Let’s get you back to Setu\./i })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Send recovery link/i }));
    expect(screen.getByText(/Enter your email address\./i)).toBeTruthy();
  });

  it("maps expired recovery and verification callback codes to clear messages", () => {
    render(<LoginForm authConfigured nextPath="/app" initialErrorCode="recovery_expired" />);
    expect(screen.getByText(/password recovery link has expired/i)).toBeTruthy();
    cleanup();

    render(<LoginForm authConfigured nextPath="/app" initialErrorCode="verification_failed" />);
    expect(screen.getByText(/email verification link has expired/i)).toBeTruthy();
  });
});
