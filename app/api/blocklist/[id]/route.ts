import { route, requireAdmin, audit, must, uuid } from "@/lib/api";

// DELETE /api/blocklist/:id (admins) — emails from this sender make tickets again (new ones only)
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  requireAdmin(ctx);
  uuid(id, "Entry", { required: true });
  const before = must(await ctx.db.from("blocked_senders").select("id, pattern").eq("id", id).single(), "Not on the block list");
  must(await ctx.db.from("blocked_senders").delete().eq("id", id).select("id"));
  await audit(ctx, "blocklist", ctx.me.org_id, "remove", before, null);
  return { ok: true };
});
