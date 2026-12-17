import { route, readJson, requireAdmin, audit, must, HttpError } from "@/lib/api";

// GET /api/blocklist — senders this organization never gets tickets from
export const GET = route(async (_req, { db }) => ({ rows: must(await db.from("blocked_senders").select("id, pattern, created_at").order("pattern")) }));

// POST /api/blocklist {patterns} (admins) — addresses or @domains, separated by new lines, commas or spaces
export const POST = route(async (req, ctx) => {
  requireAdmin(ctx);
  const b = await readJson(req);
  const list = [...new Set(String(b.patterns ?? "").toLowerCase().split(/[\s,;]+/).map((x) => x.replace(/^\d+\.$/, "").trim()).filter(Boolean))];
  const bad = list.filter((p) => !/^[^\s@]*@[^\s@]+\.[^\s@]+$/.test(p));
  if (bad.length) throw new HttpError(400, `Not an email or @domain: ${bad.slice(0, 5).join(", ")}`);
  if (!list.length || list.length > 500) throw new HttpError(400, "Add 1 to 500 addresses at a time");
  const { data, error } = await ctx.db.from("blocked_senders").upsert(list.map((pattern) => ({ pattern, created_by: ctx.me.id })), { onConflict: "org_id,pattern", ignoreDuplicates: true }).select("id, pattern");
  if (error) throw new HttpError(400, error.message);
  if (data?.length) await audit(ctx, "blocklist", ctx.me.org_id, "add", null, { patterns: data.map((d) => d.pattern) });
  return { added: data?.length ?? 0, alreadyThere: list.length - (data?.length ?? 0) };
});
