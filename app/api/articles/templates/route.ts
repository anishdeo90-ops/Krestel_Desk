import { route, readJson, audit, must, uuid, HttpError, type Row } from "@/lib/api";

// GET /api/articles/templates — starter articles, flagged if already added
export const GET = route(async (_req, { db }) => {
  const templates = must<Row[]>(await db.from("article_templates").select("id, title, folder, body").order("sort"));
  const used = must<Row[]>(await db.from("articles").select("template_id").not("template_id", "is", null));
  const added = new Set(used.map((u) => u.template_id));
  return { rows: templates.map((t) => ({ ...t, added: added.has(t.id) })) };
});

// POST /api/articles/templates {ids?: []} — copies templates in as drafts (all if no ids)
export const POST = route(async (req, ctx) => {
  const b = await readJson<{ ids?: unknown[] }>(req);
  let q = ctx.db.from("article_templates").select("id, title, folder, body");
  if (Array.isArray(b.ids) && b.ids.length) q = q.in("id", b.ids.map((v) => uuid(v, "Template", { required: true })!));
  const templates = must<Row[]>(await q);
  const used = new Set(must<Row[]>(await ctx.db.from("articles").select("template_id").not("template_id", "is", null)).map((u) => u.template_id));
  const rows = templates.filter((t) => !used.has(t.id)).map((t) => ({
    title: t.title, folder: t.folder, body: t.body, status: "draft", template_id: t.id, author_id: ctx.me.id,
  }));
  if (!rows.length) return { created: 0 };
  const { data, error } = await ctx.db.from("articles").insert(rows).select("id, title, template_id");
  if (error) throw new HttpError(400, error.message);
  for (const a of data) await audit(ctx, "article", a.id, "create", null, { title: a.title, from_template: a.template_id });
  return { created: data.length };
});
