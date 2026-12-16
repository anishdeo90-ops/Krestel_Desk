import { route, readJson, text, audit, HttpError } from "@/lib/api";
import { AGENT_COLUMNS } from "@/lib/ai-engine";

// GET /api/ai/agents — with knowledge and workflow counts
export const GET = route(async (_req, { db }) => {
  const { data, error } = await db.from("ai_agents")
    .select(`${AGENT_COLUMNS}, ai_knowledge(count), ai_workflows(count)`).order("created_at");
  if (error) throw new HttpError(400, error.message);
  return { rows: data };
});

// POST /api/ai/agents {name}
export const POST = route(async (req, ctx) => {
  const name = text((await readJson(req)).name, "Name", { required: true, max: 80 });
  const { data, error } = await ctx.db.from("ai_agents").insert({ name, created_by: ctx.me.id }).select(AGENT_COLUMNS).single();
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "ai_agent", data.id, "create", null, { name });
  return data;
});
