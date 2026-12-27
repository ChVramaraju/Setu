import { redirect } from "next/navigation";
import { AUTH_ROUTES } from "@/lib/auth/config";
import { getServerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * Protected product-entry placeholder ONLY.
 * Unauthenticated visitors are redirected server-side to `/login?next=/enter`.
 * Stage 3 — Complete Features Portal is NOT authorized yet.
 */
export default async function EnterPlaceholderPage() {
  const session = await getServerSession();

  if (!session.authenticated) {
    redirect(`${AUTH_ROUTES.login}?next=${encodeURIComponent(AUTH_ROUTES.protectedEntry)}`);
  }

  redirect("/app");
}
