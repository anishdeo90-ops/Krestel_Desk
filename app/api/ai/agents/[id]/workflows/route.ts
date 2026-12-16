import { route, readJson, uuid, audit, must, HttpError } from "@/lib/api";

// POST /api/ai/agents/:id/workflows {template_id?} — from scratch or from a template
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  uuid(id, "AI agent", { required: true });
  must(await ctx.db.from("ai_agents").select("id").eq("id", id).single(), "AI agent not found");
  const b = await readJson(req).catch(() => ({} as Record<string, unknown>));
  const templateId = uuid(b.template_id, "Template");
  let row: Record<string, unknown> = { name: `Untitled workflow — ${new Date().toLocaleDateString("en-GB")}`, trigger: "", steps: [] };
  if (templateId) {
    const t = must(await ctx.db.from("ai_workflow_templates").select("*").eq("id", templateId).single(), "Template not found");
    row = { name: t.name, description: t.description, trigger: t.trigger, steps: t.steps, template_id: t.id };
  }
  const { data, error } = await ctx.db.from("ai_workflows").insert({ ...row, agent_id: id, created_by: ctx.me.id }).select("*").single();
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "ai_workflow", data.id, "create", null, { agent_id: id, name: data.name, from_template: templateId });
  return data;
});
