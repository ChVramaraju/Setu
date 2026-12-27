import { PortalShell } from "@/components/portal/PortalShell";

export const dynamic = "force-dynamic";

/**
 * Isolated Hackathon Demo Entry Layout (`/demo/*`).
 * Does NOT require Supabase credentials, Google OAuth, or external API keys.
 * Does NOT weaken or bypass authentication on production `/app/*` routes.
 */
export default function DemoPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PortalShell
      demoMode
      auth={{
        configured: false,
        authenticated: false,
        user: null,
      }}
    >
      {children}
    </PortalShell>
  );
}
