import { route, readJson, uuid, oneOf, audit, HttpError } from "@/lib/api";
import { STATUSES, statusPatch } from "@/lib/tickets";

// POST /api/tickets/bulk {ids: [], action: "assign"|"status"|"delete", value?}
export const POST = route(async (req, ctx) => {
  const b = await readJson<{ ids?: unknown; action?: unknown; value?: unknown }>(req);
  if (!Array.isArray(b.ids) || b.ids.length === 0 || b.ids.length > 500) throw new HttpError(400, "Pick between 1 and 500 tickets");
  const ids = b.ids.map((v) => uuid(v, "Ticket", { required: true })!);
  const action = oneOf(b.action, "Action", ["assign", "status", "delete"] as const);
  const { data: rows } = await ctx.db.from("tickets").select("id, status, assignee_id").in("id", ids);
  if (!rows?.length) throw new HttpError(404, "Tickets not found");

  if (action === "delete") {
    const { data } = await ctx.db.from("tickets").delete().in("id", ids).select("id");
    if (!data?.length) throw new HttpError(403, "Only admins can delete tickets");
    for (const r of rows) await audit(ctx, "ticket", r.id, "delete", r, null);
    return { updated: data.length };
  }

  const now = new Date().toISOString();
  let updated = 0;
  for (const r of rows) {
    const patch = action === "assign"
      ? { assignee_id: uuid(b.value, "Agent") }
      : statusPatch(r.status, oneOf(b.value, "Status", STATUSES), now);
    const field = action === "assign" ? "assignee_id" : "status";
    const from = (r as Record<string, unknown>)[field];
    const to = (patch as Record<string, unknown>)[field];
    if (from === to) continue;
    const { error } = await ctx.db.from("tickets").update(patch).eq("id", r.id);
    if (error) throw new HttpError(400, error.message);
    await ctx.db.from("ticket_events").insert({
      ticket_id: r.id, actor_profile_id: ctx.me.id, event_type: action === "assign" ? "assignment" : "status_change", detail: { field, from, to, bulk: true },
    });
    await audit(ctx, "ticket", r.id, "update", { [field]: from }, { [field]: to, bulk: true });
    updated++;
  }
  return { updated };
});
