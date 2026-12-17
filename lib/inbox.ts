import { createAdminClient } from "@/lib/supabase/admin";

/** A connected Gmail inbox and the Composio account that reads it. Server-only (holds the API key). */
export type Inbox = { orgId: string; email: string; apiKey: string; accountId: string; userId: string; fromEnv: boolean };

/** True once the server's own mailbox is set (COMPOSIO_GMAIL_* in .env; TRUEREVO's). */
export const inboxConfigured = () => !!process.env.COMPOSIO_GMAIL_CONNECTED_ACCOUNT_ID && !!process.env.COMPOSIO_GMAIL_ACCOUNT_EMAIL;

/** The server's own mailbox, linked to one organization through gmail_sync_state. */
async function envInbox(): Promise<Inbox | null> {
  if (!inboxConfigured()) return null;
  const { data } = await createAdminClient().from("gmail_sync_state").select("org_id").eq("id", 1).single();
  if (!data?.org_id) return null;
  return {
    orgId: data.org_id as string, email: process.env.COMPOSIO_GMAIL_ACCOUNT_EMAIL!.toLowerCase(), fromEnv: true,
    apiKey: process.env.COMPOSIO_API_KEY!, accountId: process.env.COMPOSIO_GMAIL_CONNECTED_ACCOUNT_ID!, userId: process.env.COMPOSIO_USER_ID ?? "",
  };
}

type Row = { org_id: string; email: string; composio_api_key: string; connected_account_id: string; composio_user_id: string };
const fromRow = (r: Row): Inbox => ({ orgId: r.org_id, email: r.email, apiKey: r.composio_api_key, accountId: r.connected_account_id, userId: r.composio_user_id, fromEnv: false });

/** The inbox an organization sends and receives through, or null when it has none. */
export async function inboxFor(orgId: string): Promise<Inbox | null> {
  const env = await envInbox();
  if (env?.orgId === orgId) return env;
  const { data } = await createAdminClient().from("org_inboxes").select("org_id, email, composio_api_key, connected_account_id, composio_user_id").eq("org_id", orgId).maybeSingle();
  return data ? fromRow(data as Row) : null;
}

/** Every connected inbox (the server's own first). */
export async function allInboxes(): Promise<Inbox[]> {
  const env = await envInbox();
  const { data } = await createAdminClient().from("org_inboxes").select("org_id, email, composio_api_key, connected_account_id, composio_user_id");
  return [...(env ? [env] : []), ...((data ?? []) as Row[]).filter((r) => r.org_id !== env?.orgId).map(fromRow)];
}

/** Kept for callers that only need to know whether an organization has an inbox. */
export async function inboxOrgId(): Promise<string | null> {
  return (await envInbox())?.orgId ?? null;
}
