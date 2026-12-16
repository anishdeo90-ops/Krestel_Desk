import { route, readJson, text, audit, HttpError } from "@/lib/api";
import { isUnresolved } from "@/lib/tickets";

// GET /api/companies?q
export const GET = route(async (req, { db }) => {
  const s = (new URL(req.url).searchParams.get("q") ?? "").replace(/[",()\\*%]/g, " ").trim().slice(0, 100);
  let q = db.from("companies").select("id, name, domain, created_at, contacts(id, tickets(status))");
  if (s) q = q.or(`name.ilike."*${s}*",domain.ilike."*${s}*"`);
  const { data, error } = await q.order("name").limit(1000);
  if (error) throw new HttpError(400, error.message);
  return {
    rows: data.map(({ contacts, ...c }) => ({
      ...c,
      contact_count: contacts.length,
      open_tickets: contacts.reduce((n, x) => n + x.tickets.filter((t) => isUnresolved(t.status)).length, 0),
    })),
  };
});

// POST /api/companies {name, domain?}
export const POST = route(async (req, ctx) => {
  const b = await readJson(req);
  const fields = { name: text(b.name, "Name", { required: true, max: 200 }), domain: text(b.domain, "Domain", { max: 200 }) };
  const { data, error } = await ctx.db.from("companies").insert(fields).select("id, name, domain").single();
  if (error?.code === "23505") throw new HttpError(409, "A company with that name already exists");
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "company", data.id, "create", null, fields);
  return data;
});
