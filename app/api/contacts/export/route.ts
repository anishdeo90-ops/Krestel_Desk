import { route, csvResponse, audit, HttpError } from "@/lib/api";

// GET /api/contacts/export -> CSV that the import accepts back
export const GET = route(async (_req, ctx) => {
  const { data, error } = await ctx.db.from("contacts").select("full_name, email, phone, title, is_vip, created_at, companies(name)").order("full_name").limit(50000);
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "contact", "*", "export", null, { rows: data.length });
  return csvResponse(`contacts-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["name", "email", "phone", "title", "company", "vip", "created"],
    ...data.map((c) => [c.full_name, c.email, c.phone, c.title, (c.companies as { name?: string } | null)?.name, c.is_vip ? "yes" : "", c.created_at]),
  ]);
});
