import { route, readJson, text, audit, diff, must, uuid, HttpError, type Row } from "@/lib/api";
import { AGENT_COLUMNS, type AgentConfig } from "@/lib/ai-engine";
import { mergeConfig } from "@/lib/ai-fields";
import { createAdminClient } from "@/lib/supabase/admin";

type P = { id: string };

// GET /api/ai/agents/:id — agent, knowledge (without full text), workflows, publishable articles
export const GET = route<P>(async (_req, { db }, { id }) => {
  uuid(id, "AI agent", { required: true });
  const agent = must(await db.from("ai_agents").select(AGENT_COLUMNS).eq("id", id).single(), "AI agent not found");
  const [knowledge, workflows, articles, conversations] = await Promise.all([
    db.from("ai_knowledge").select("id, kind, title, url, article_id, size_bytes, status, error, created_at, content").eq("agent_id", id).order("created_at", { ascending: false }),
    db.from("ai_workflows").select("id, name, description, status, trigger, steps, template_id, created_at, updated_at").eq("agent_id", id).order("created_at"),
    db.from("articles").select("id, title, folder").eq("status", "published").order("title"),
    db.from("ai_conversations").select("id, channel, visitor_name, visitor_email, handed_over, ticket_id, created_at, ai_messages(count)").eq("agent_id", id).order("created_at", { ascending: false }).limit(30),
  ]);
  return {
    agent,
    knowledge: must<Row[]>(knowledge).map((k) => ({ ...k, content: k.kind === "qa" ? k.content : undefined, chars: k.content?.length ?? 0 })),
    workflows: must(workflows),
    articles: must(articles),
    conversations: must(conversations),
  };
});

// PATCH /api/ai/agents/:id {name?, active?, context?, instructions?, config?: {...partial}, channels?: {web?}}
export const PATCH = route<P>(async (req, ctx, { id }) => {
  uuid(id, "AI agent", { required: true });
  const b = await readJson(req);
  const before = must(await ctx.db.from("ai_agents").select(AGENT_COLUMNS).eq("id", id).single(), "AI agent not found") as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  if ("name" in b) patch.name = text(b.name, "Name", { required: true, max: 80 });
  if ("active" in b) patch.active = !!b.active;
  if ("context" in b) patch.context = text(b.context, "Business description", { max: 500 }) ?? "";
  if ("instructions" in b) patch.instructions = text(b.instructions, "Instructions", { max: 500 }) ?? "";
  if ("config" in b) {
    if (!b.config || typeof b.config !== "object") throw new HttpError(400, "config must be an object");
    patch.config = mergeConfig(before.config as AgentConfig, b.config as Record<string, unknown>);
  }
  if ("channels" in b) {
    const c = b.channels as Record<string, unknown>;
    if (!c || typeof c !== "object" || Object.keys(c).some((k) => k !== "web")) throw new HttpError(400, "Only the website chat channel can be switched here");
    patch.channels = { ...(before.channels as object), web: !!c.web };
  }
  const d = diff(before, patch);
  if (!d.changed) return before;
  const data = must(await ctx.db.from("ai_agents").update(patch).eq("id", id).select(AGENT_COLUMNS).single());
  await audit(ctx, "ai_agent", id, "update", d.before, d.after);
  return data;
});

// DELETE /api/ai/agents/:id — also removes its uploaded files
export const DELETE = route<P>(async (_req, ctx, { id }) => {
  uuid(id, "AI agent", { required: true });
  const before = must(await ctx.db.from("ai_agents").select("id, name").eq("id", id).single(), "AI agent not found");
  const { data: files } = await ctx.db.from("ai_knowledge").select("storage_path").eq("agent_id", id).not("storage_path", "is", null);
  const { data } = await ctx.db.from("ai_agents").delete().eq("id", id).select("id");
  if (!data?.length) throw new HttpError(403, "You can't delete this agent");
  const paths = (files ?? []).map((f) => f.storage_path as string);
  if (paths.length) await createAdminClient().storage.from("knowledge").remove(paths);
  await audit(ctx, "ai_agent", id, "delete", before, null);
  return { ok: true };
});
