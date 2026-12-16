import { route, readJson, audit, HttpError, uuid } from "@/lib/api";
import { CONTACT_COLUMNS, contactFields, dupeEmail, withCompanyName } from "@/lib/contact-service";

const PER_PAGE = 50;

// GET /api/contacts?q&company&vip&page
export const GET = route(async (req, { db }) => {
  const sp = new URL(req.url).searchParams;
  const page = Math.max(0, Number(sp.get("page")) || 0);
  let q = db.from("contacts").select(CONTACT_COLUMNS, { count: "exact" });
  const s = (sp.get("q") ?? "").replace(/[",()\\*%]/g, " ").trim().slice(0, 100);
  if (s) q = q.or(`full_name.ilike."*${s}*",email.ilike."*${s}*",phone.ilike."*${s}*",title.ilike."*${s}*"`);
  const company = sp.get("company");
  if (company === "none") q = q.is("company_id", null);
  else if (company) q = q.eq("company_id", uuid(company, "Company"));
  if (sp.get("vip") === "1") q = q.eq("is_vip", true);
  const { data, count, error } = await q.order("full_name", { ascending: true, nullsFirst: false }).range(page * PER_PAGE, page * PER_PAGE + PER_PAGE - 1);
  if (error) throw new HttpError(400, error.message);
  return { rows: data, total: count ?? 0, page, perPage: PER_PAGE };
});

// POST /api/contacts {full_name, email, phone?, title?, company_id?, is_vip?}
export const POST = route(async (req, ctx) => {
  const fields = await withCompanyName(ctx, contactFields(await readJson(req), true));
  const { data, error } = await ctx.db.from("contacts").insert(fields).select(CONTACT_COLUMNS).single();
  dupeEmail(error);
  await audit(ctx, "contact", data!.id, "create", null, fields);
  return data;
});
