import { HttpError, uuid } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AgentConfig } from "@/lib/ai-engine";

/** The agent, only if it is active and its website chat is switched on. */
export async function liveAgent(agentId: string) {
  uuid(agentId, "Agent", { required: true });
  const { data } = await createAdminClient().from("ai_agents").select("id, active, channels, config").eq("id", agentId).maybeSingle();
  if (!data || !data.active || !(data.channels as { web?: boolean })?.web) throw new HttpError(404, "This chat isn't available");
  return data as { id: string; config: AgentConfig };
}
