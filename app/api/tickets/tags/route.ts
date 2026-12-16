import { route, must } from "@/lib/api";

// GET /api/tickets/tags — tags already used in this organization, most used first (for suggestions)
export const GET = route(async (_req, { db }) => {
  const rows = must(await db.from("tickets").select("tags").neq("tags", "{}").order("created_at", { ascending: false }).limit(5000)) as { tags: string[] }[];
  const count = new Map<string, number>();
  for (const r of rows) for (const t of r.tags) count.set(t, (count.get(t) ?? 0) + 1);
  return { tags: [...count.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t) };
});
