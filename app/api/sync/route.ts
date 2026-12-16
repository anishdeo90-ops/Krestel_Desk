import { route, HttpError } from "@/lib/api";
import { runIngestion } from "@/lib/ingest";
import { createAdminClient } from "@/lib/supabase/admin";
import { inboxOrgId } from "@/lib/inbox";

// POST /api/sync — pull new Gmail messages into tickets now
export const POST = route(async (_req, { me }) => {
  if ((await inboxOrgId()) !== me.org_id) return { noInbox: true, created: 0, appended: 0, scanned: 0 };
  try {
    const result = await runIngestion();
    return { ...result, syncedAt: new Date().toISOString() };
  } catch (e) {
    throw new HttpError(502, `Gmail sync failed: ${e instanceof Error ? e.message : "unknown error"}`);
  }
});

// GET /api/sync — when the inbox was last synced
export const GET = route(async (_req, { me }) => {
  const { data } = await createAdminClient().from("gmail_sync_state").select("last_synced_at, org_id").eq("id", 1).single();
  if ((await inboxOrgId()) !== me.org_id || data?.org_id !== me.org_id) return { noInbox: true, lastSyncedAt: null, inbox: null };
  return { lastSyncedAt: data?.last_synced_at ?? null, inbox: process.env.COMPOSIO_GMAIL_ACCOUNT_EMAIL ?? null };
});
