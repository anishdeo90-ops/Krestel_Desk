import { route, readJson, text, audit, must, uuid, requireAdmin, HttpError } from "@/lib/api";

type P = { id: string };

// PATCH /api/ticket-fields/:id {label?, options?} (admins) — the type of a field can't change once made
export const PATCH = route<P>(async (req, ctx, { id }) => {
  requireAdmin(ctx);
  uuid(id, "Field", { required: true });
  const b = await readJson(req);
  const before = must(await ctx.db.from("ticket_fields").select("id, label, kind, options").eq("id", id).single(), "Field not found");
  const patch: Record<string, unknown> = {};
  if ("label" in b) patch.label = text(b.label, "Field name", { required: true, max: 60 });
  if ("options" in b && before.kind === "dropdown") {
    const list = (Array.isArray(b.options) ? b.options : String(b.options ?? "").split(/\r?\n|,/)).map((x: unknown) => String(x).trim()).filter(Boolean);
    if (!list.length || list.length > 100) throw new HttpError(400, "A dropdown needs 1 to 100 choices");
    patch.options = [...new Set(list)];
  }
  const { data, error } = await ctx.db.from("ticket_fields").update(patch).eq("id", id).select("id, label, kind, options, position").single();
  if (error?.code === "23505") throw new HttpError(409, "A field with that name already exists");
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "ticket_field", id, "update", before, data);
  return data;
});

// DELETE /api/ticket-fields/:id (admins) — values already on tickets stay in their history
export const DELETE = route<P>(async (_req, ctx, { id }) => {
  requireAdmin(ctx);
  uuid(id, "Field", { required: true });
  const before = must(await ctx.db.from("ticket_fields").select("id, label, kind, options").eq("id", id).single(), "Field not found");
  must(await ctx.db.from("ticket_fields").delete().eq("id", id).select("id"));
  await audit(ctx, "ticket_field", id, "delete", before, null);
  return { ok: true };
});
