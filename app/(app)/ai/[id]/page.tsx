import { redirect } from "next/navigation";
export default async function AgentHome({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/ai/${(await params).id}/overview`);
}
