import { route, readJson, text, oneOf, requireAdmin, audit, diff, must, uuid, HttpError } from "@/lib/api";

// PATCH /api/agents/:id {full_name?, role?, is_active?} — admins, or yourself for your name
export const PATCH = route<{ id: string }>(async (req, ctx, { id }) => {
  uuid(id, "Agent", { required: true });
  const b = await readJson(req);
  const self = id === ctx.me.id;
  if (!self || "role" in b || "is_active" in b) requireAdmin(ctx);
  if (self && (b.is_active === false || (b.role && b.role !== "admin"))) throw new HttpError(400, "You can't disable or demote yourself");
  const before = must(await ctx.db.from("profiles").select("id, full_name, role, is_active").eq("id", id).single(), "Agent not found") as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  if ("full_name" in b) patch.full_name = text(b.full_name, "Name", { required: true, max: 120 });
  if ("role" in b) patch.role = oneOf(b.role, "Role", ["agent", "admin"] as const);
  if ("is_active" in b) patch.is_active = !!b.is_active;
  const d = diff(before, patch);
  if (!d.changed) return before;
  const data = must(await ctx.db.from("profiles").update(patch).eq("id", id).select("id, full_name, email, role, is_active").single());
  await audit(ctx, "agent", id, "update", d.before, d.after);
  return data;
});
