import { route, must } from "@/lib/api";

// GET /api/ai/workflow-templates
export const GET = route(async (_req, { db }) => ({
  rows: must(await db.from("ai_workflow_templates").select("id, name, description, trigger, steps").order("sort")),
}));
