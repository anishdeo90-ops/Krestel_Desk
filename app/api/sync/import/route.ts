import { route, HttpError, requireAdmin, audit } from "@/lib/api";
import { runIngestion } from "@/lib/ingest";
import { createAdminClient } from "@/lib/supabase/admin";
import { inboxFor } from "@/lib/inbox";

// POST /api/sync/import {days} — admin: bring in the last N days of the support mailbox
// (customer emails and the team's replies), threaded into tickets with their real dates.
export const POST = route(async (req, ctx) => {
  requireAdmin(ctx);
  if (!(await inboxFor(ctx.me.org_id))) throw new HttpError(400, "No email inbox is connected to your organization");
  const days = Number((await req.json().catch(() => ({})))?.days ?? 90);
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new HttpError(400, "days must be a whole number from 1 to 365");
  const result = await runIngestion({ orgId: ctx.me.org_id, importSinceMs: Date.now() - days * 86400_000 });
  // History: a conversation the team answered last, more than 3 days ago, is treated as resolved.
  const cutoff = new Date(Date.now() - 3 * 86400_000).toISOString();
  const db = createAdminClient();
  const { data: old } = await db.from("tickets").select("id, last_agent_msg_at")
    .eq("org_id", ctx.me.org_id).eq("status", "pending").lt("last_agent_msg_at", cutoff);
  for (const t of old ?? []) await db.from("tickets").update({ status: "resolved", resolved_at: t.last_agent_msg_at }).eq("id", t.id);
  await audit(ctx, "inbox", ctx.me.org_id, "import", null, { days, ...result, resolved: old?.length ?? 0 });
  return { ...result, resolved: old?.length ?? 0 };
});
