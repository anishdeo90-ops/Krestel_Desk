import { createAdminClient } from "@/lib/supabase/admin";

/** True once a support mailbox is connected (COMPOSIO_GMAIL_* set in .env). */
export const inboxConfigured = () => !!process.env.COMPOSIO_GMAIL_CONNECTED_ACCOUNT_ID && !!process.env.COMPOSIO_GMAIL_ACCOUNT_EMAIL;

/** The organization the connected mailbox belongs to, or null when no mailbox is connected. */
export async function inboxOrgId(): Promise<string | null> {
  if (!inboxConfigured()) return null;
  const { data } = await createAdminClient().from("gmail_sync_state").select("org_id").eq("id", 1).single();
  return (data?.org_id as string) ?? null;
}
