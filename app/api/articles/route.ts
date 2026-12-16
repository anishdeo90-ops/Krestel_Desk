import { route, readJson, oneOf, audit, HttpError } from "@/lib/api";
import { articleFields } from "@/lib/article-fields";

// GET /api/articles?q&status
export const GET = route(async (req, { db }) => {
  const sp = new URL(req.url).searchParams;
  const s = (sp.get("q") ?? "").replace(/[",()\\*%]/g, " ").trim().slice(0, 100);
  let q = db.from("articles").select("id, title, folder, status, body, author_id, template_id, created_at, updated_at");
  if (s) q = q.or(`title.ilike."*${s}*",body.ilike."*${s}*",folder.ilike."*${s}*"`);
  const status = sp.get("status");
  if (status) q = q.eq("status", oneOf(status, "Status", ["draft", "published"] as const));
  const { data, error } = await q.order("updated_at", { ascending: false }).limit(1000);
  if (error) throw new HttpError(400, error.message);
  return { rows: data };
});

// POST /api/articles {title, body, folder?, status?}
export const POST = route(async (req, ctx) => {
  const f: Record<string, unknown> = { ...articleFields(await readJson(req), true), author_id: ctx.me.id };
  const { data, error } = await ctx.db.from("articles").insert(f).select("*").single();
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "article", data.id, "create", null, { title: f.title, status: data.status });
  return data;
});
