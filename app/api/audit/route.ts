import { route, HttpError } from "@/lib/api";

const PER_PAGE = 50;

// GET /api/audit?entity&entity_id&actor&page — the change history across the app
export const GET = route(async (req, { db }) => {
  const sp = new URL(req.url).searchParams;
  const page = Math.max(0, Number(sp.get("page")) || 0);
  let q = db.from("audit_log").select("id, entity, entity_id, action, actor_id, before, after, created_at", { count: "exact" });
  if (sp.get("entity")) q = q.eq("entity", sp.get("entity")!);
  if (sp.get("entity_id")) q = q.eq("entity_id", sp.get("entity_id")!);
  if (sp.get("actor")) q = q.eq("actor_id", sp.get("actor")!);
  const { data, count, error } = await q.order("created_at", { ascending: false }).range(page * PER_PAGE, page * PER_PAGE + PER_PAGE - 1);
  if (error) throw new HttpError(400, error.message);
  return { rows: data, total: count ?? 0, page, perPage: PER_PAGE };
});
