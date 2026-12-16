import { route, readJson, text, oneOf, uuid, audit, diff, must, HttpError } from "@/lib/api";
import { stepsField } from "@/lib/ai-fields";

type P = { id: string };

// GET /api/ai/workflows/:id
export const GET = route<P>(async (_req, { db }, { id }) => {
  uuid(id, "Workflow", { required: true });
  return must(await db.from("ai_workflows").select("*, ai_agents(id, name)").eq("id", id).single(), "Workflow not found");
});

// PATCH /api/ai/workflows/:id {name?, description?, trigger?, steps?, status?}
// Publishing needs a trigger and every step filled in.
export const PATCH = route<P>(async (req, ctx, { id }) => {
  uuid(id, "Workflow", { required: true });
  const b = await readJson(req);
  const before = must(await ctx.db.from("ai_workflows").select("*").eq("id", id).single(), "Workflow not found") as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  if ("name" in b) patch.name = text(b.name, "Name", { required: true, max: 120 });
  if ("description" in b) patch.description = text(b.description, "Description", { max: 300 }) ?? "";
  if ("trigger" in b) patch.trigger = text(b.trigger, "Trigger", { max: 500 }) ?? "";
  if ("steps" in b) patch.steps = stepsField(b.steps);
  if ("status" in b) patch.status = oneOf(b.status, "Status", ["draft", "live"] as const);

  const next = { ...before, ...patch } as { status: string; trigger: string; steps: { text: string }[] };
  if (patch.status === "live" && (!next.trigger.trim() || !next.steps.length || next.steps.some((s) => !s.text.trim())))
    throw new HttpError(400, "Add a trigger and fill in every step before publishing");

  const d = diff(before, patch);
  if (!d.changed) return before;
  const data = must(await ctx.db.from("ai_workflows").update(patch).eq("id", id).select("*").single());
  await audit(ctx, "ai_workflow", id, "update", d.before, d.after);
  return data;
});

// DELETE /api/ai/workflows/:id
export const DELETE = route<P>(async (_req, ctx, { id }) => {
  uuid(id, "Workflow", { required: true });
  const before = must(await ctx.db.from("ai_workflows").select("id, agent_id, name, status").eq("id", id).single(), "Workflow not found");
  const { data } = await ctx.db.from("ai_workflows").delete().eq("id", id).select("id");
  if (!data?.length) throw new HttpError(403, "You can't delete this workflow");
  await audit(ctx, "ai_workflow", id, "delete", before, null);
  return { ok: true };
});
