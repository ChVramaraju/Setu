import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/PortalShell";
import { AUTH_ROUTES } from "@/lib/auth/config";
import { getServerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession();

  // Strictly enforce real authentication whenever Supabase Auth is configured.
  if (session.configured && !session.authenticated) {
    redirect(`${AUTH_ROUTES.login}?next=${encodeURIComponent("/app")}`);
  }

  return <PortalShell auth={session}>{children}</PortalShell>;
}
