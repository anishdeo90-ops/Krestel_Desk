import { route, readJson, text, audit, must, uuid } from "@/lib/api";

type P = { id: string };

// PATCH /api/canned/:id {title?, body?, is_default?}
export const PATCH = route<P>(async (req, ctx, { id }) => {
  uuid(id, "Canned response", { required: true });
  const b = await readJson(req);
  const before = must(await ctx.db.from("canned_responses").select("id, title, body, is_default").eq("id", id).single(), "Canned response not found");
  const patch: Record<string, unknown> = {};
  if ("title" in b) patch.title = text(b.title, "Title", { required: true, max: 120 });
  if ("body" in b) patch.body = text(b.body, "Message", { required: true, max: 20000 });
  if ("is_default" in b) patch.is_default = b.is_default === true;
  if (patch.is_default) await ctx.db.from("canned_responses").update({ is_default: false }).neq("id", id).eq("is_default", true);
  const data = must(await ctx.db.from("canned_responses").update(patch).eq("id", id).select("id, title, body, is_default").single());
  await audit(ctx, "canned_response", id, "update", before, data);
  return data;
});

// DELETE /api/canned/:id
export const DELETE = route<P>(async (_req, ctx, { id }) => {
  uuid(id, "Canned response", { required: true });
  const before = must(await ctx.db.from("canned_responses").select("id, title, body").eq("id", id).single(), "Canned response not found");
  must(await ctx.db.from("canned_responses").delete().eq("id", id).select("id"));
  await audit(ctx, "canned_response", id, "delete", before, null);
  return { ok: true };
});
