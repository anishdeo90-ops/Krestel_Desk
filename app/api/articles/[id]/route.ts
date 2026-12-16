import { route, readJson, audit, diff, must, uuid, HttpError } from "@/lib/api";
import { articleFields } from "@/lib/article-fields";

type P = { id: string };

// GET /api/articles/:id — article + which AI agents use it + history
export const GET = route<P>(async (_req, { db }, { id }) => {
  uuid(id, "Article", { required: true });
  const article = must(await db.from("articles").select("*").eq("id", id).single(), "Article not found");
  const usedBy = must(await db.from("ai_knowledge").select("agent_id, ai_agents(id, name)").eq("article_id", id));
  const history = must(await db.from("audit_log").select("id, action, actor_id, before, after, created_at").eq("entity", "article").eq("entity_id", id).order("created_at", { ascending: false }).limit(50));
  return { article, usedBy, history };
});

// PATCH /api/articles/:id — linked AI knowledge copies are refreshed too
export const PATCH = route<P>(async (req, ctx, { id }) => {
  uuid(id, "Article", { required: true });
  const before = must(await ctx.db.from("articles").select("*").eq("id", id).single(), "Article not found") as Record<string, unknown>;
  const f = articleFields(await readJson(req), false);
  const d = diff(before, f);
  if (!d.changed) return before;
  const data = must(await ctx.db.from("articles").update(f).eq("id", id).select("*").single());
  await ctx.db.from("ai_knowledge").update({ title: data.title, content: data.body }).eq("article_id", id);
  // A draft is no longer customer-facing: AI agents stop using it.
  if (d.after.status === "draft") await ctx.db.from("ai_knowledge").delete().eq("article_id", id);
  await audit(ctx, "article", id, "update", trimBody(d.before), trimBody(d.after));
  return data;
});

// DELETE /api/articles/:id (admins)
export const DELETE = route<P>(async (_req, ctx, { id }) => {
  uuid(id, "Article", { required: true });
  const before = must(await ctx.db.from("articles").select("id, title, folder, status").eq("id", id).single(), "Article not found");
  const { data } = await ctx.db.from("articles").delete().eq("id", id).select("id");
  if (!data?.length) throw new HttpError(403, "Only admins can delete articles");
  await audit(ctx, "article", id, "delete", before, null);
  return { ok: true };
});

const trimBody = (o: Record<string, unknown>) =>
  "body" in o ? { ...o, body: String(o.body ?? "").slice(0, 300) + (String(o.body ?? "").length > 300 ? "…" : "") } : o;
