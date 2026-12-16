import { route, audit, HttpError, isEmail } from "@/lib/api";
import { csvObjects } from "@/lib/csv";

// POST /api/contacts/import (multipart: file=<csv>) — columns: name, email, phone, title, company
// Existing emails are skipped, unknown companies are created.
export const POST = route(async (req, ctx) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a CSV file");
  if (file.size > 5 * 1024 * 1024) throw new HttpError(400, "CSV must be under 5 MB");
  const rows = csvObjects(await file.text());
  if (!rows.length) throw new HttpError(400, "The CSV has no rows");
  if (!("email" in rows[0]) || !("name" in rows[0] || "full_name" in rows[0])) throw new HttpError(400, 'The CSV needs "name" and "email" columns');

  const { data: existing } = await ctx.db.from("contacts").select("email");
  const taken = new Set((existing ?? []).map((c) => (c.email ?? "").toLowerCase()));
  const { data: companies } = await ctx.db.from("companies").select("id, name");
  const byName = new Map((companies ?? []).map((c) => [c.name.toLowerCase(), c]));

  const skipped: { row: number; reason: string }[] = [];
  const inserts: Record<string, unknown>[] = [];
  for (const [i, r] of rows.entries()) {
    const email = (r.email ?? "").toLowerCase();
    const name = r.name || r.full_name || "";
    if (!name || !isEmail(email)) { skipped.push({ row: i + 2, reason: "missing name or invalid email" }); continue; }
    if (taken.has(email)) { skipped.push({ row: i + 2, reason: "email already exists" }); continue; }
    taken.add(email);
    let company: { id: string; name: string } | undefined;
    const cName = (r.company ?? "").trim();
    if (cName) {
      company = byName.get(cName.toLowerCase());
      if (!company) {
        const { data, error } = await ctx.db.from("companies").insert({ name: cName }).select("id, name").single();
        if (error || !data) throw new HttpError(400, `Could not create company "${cName}": ${error?.message}`);
        company = data;
        byName.set(cName.toLowerCase(), data);
        await audit(ctx, "company", data.id, "create", null, { name: cName, via: "contact import" });
      }
    }
    inserts.push({
      full_name: name.slice(0, 200), email, phone: (r.phone ?? "").slice(0, 50) || null, title: (r.title ?? "").slice(0, 120) || null,
      company_id: company?.id ?? null, company: company?.name ?? null,
    });
  }
  let created = 0;
  for (let i = 0; i < inserts.length; i += 500) {
    const { data, error } = await ctx.db.from("contacts").insert(inserts.slice(i, i + 500)).select("id");
    if (error) throw new HttpError(400, error.message);
    created += data?.length ?? 0;
  }
  await audit(ctx, "contact", "*", "import", null, { file: file.name, created, skipped: skipped.length });
  return { created, skipped };
});
