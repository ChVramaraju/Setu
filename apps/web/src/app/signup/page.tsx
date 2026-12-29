import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { SignupForm } from "@/components/auth/SignupForm";
import { AUTH_ROUTES, sanitizeNextPath } from "@/lib/auth/config";
import { getServerSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Create account — Setu",
  description: "Begin your family's Setu journey.",
};

export const dynamic = "force-dynamic";

interface SignupPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function SignupPage({ searchParams }: SignupPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next, AUTH_ROUTES.protectedEntry);
  const session = await getServerSession();

  if (session.authenticated) {
    redirect(nextPath);
  }

  return (
    <AuthLayout>
      <SignupForm authConfigured={session.configured} nextPath={nextPath} />
    </AuthLayout>
  );
}
