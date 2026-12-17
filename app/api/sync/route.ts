import { route, HttpError } from "@/lib/api";
import { runIngestion } from "@/lib/ingest";
import { createAdminClient } from "@/lib/supabase/admin";
import { inboxFor } from "@/lib/inbox";

// POST /api/sync — pull new Gmail messages into this organization's tickets now
export const POST = route(async (_req, { me }) => {
  if (!(await inboxFor(me.org_id))) return { noInbox: true, created: 0, appended: 0, scanned: 0 };
  try {
    const result = await runIngestion({ orgId: me.org_id });
    return { ...result, syncedAt: new Date().toISOString() };
  } catch (e) {
    throw new HttpError(502, `Gmail sync failed: ${e instanceof Error ? e.message : "unknown error"}`);
  }
});

// GET /api/sync — this organization's inbox address and when it was last checked
export const GET = route(async (_req, { me }) => {
  const inbox = await inboxFor(me.org_id);
  if (!inbox) return { noInbox: true, lastSyncedAt: null, inbox: null };
  const db = createAdminClient();
  const { data } = inbox.fromEnv
    ? await db.from("gmail_sync_state").select("last_synced_at").eq("id", 1).single()
    : await db.from("org_inboxes").select("last_synced_at").eq("org_id", me.org_id).single();
  return { lastSyncedAt: data?.last_synced_at ?? null, inbox: inbox.email, ownConnection: !inbox.fromEnv };
});
