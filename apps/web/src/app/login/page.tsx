import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { LoginForm } from "@/components/auth/LoginForm";
import { AUTH_ROUTES, sanitizeNextPath } from "@/lib/auth/config";
import { getServerSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Sign in — Setu",
  description: "Sign in to Setu, your thoughtful AI family companion.",
};

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next, AUTH_ROUTES.protectedEntry);
  const session = await getServerSession();

  if (session.authenticated) {
    redirect(nextPath);
  }

  return (
    <AuthLayout>
      <LoginForm
        authConfigured={session.configured}
        nextPath={nextPath}
        initialErrorCode={params.error}
      />
    </AuthLayout>
  );
}
