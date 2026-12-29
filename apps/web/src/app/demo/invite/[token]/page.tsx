import { InviteAcceptView } from "@/components/family/InviteAcceptView";

export default async function DemoInviteAcceptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <InviteAcceptView token={token} />;
}
