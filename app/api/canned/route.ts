import { route, readJson, text, audit, must } from "@/lib/api";

// GET /api/canned — the organization's canned responses
export const GET = route(async (_req, { db }) => ({
  rows: must(await db.from("canned_responses").select("id, title, body, is_default").order("is_default", { ascending: false }).order("title")),
}));

// POST /api/canned {title, body, is_default?}
export const POST = route(async (req, ctx) => {
  const b = await readJson(req);
  const row = { title: text(b.title, "Title", { required: true, max: 120 })!, body: text(b.body, "Message", { required: true, max: 20000 })!, is_default: b.is_default === true, created_by: ctx.me.id };
  if (row.is_default) await ctx.db.from("canned_responses").update({ is_default: false }).eq("is_default", true);
  const data = must(await ctx.db.from("canned_responses").insert(row).select("id, title, body, is_default").single());
  await audit(ctx, "canned_response", data.id, "create", null, row);
  return data;
});
