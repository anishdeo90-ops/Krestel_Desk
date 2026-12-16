import { route, readJson, text, audit, diff, must, uuid, HttpError, type Row } from "@/lib/api";
import { UNRESOLVED } from "@/lib/tickets";

type P = { id: string };

// GET /api/companies/:id — company, its contacts, their open tickets
export const GET = route<P>(async (_req, { db }, { id }) => {
  uuid(id, "Company", { required: true });
  const company = must(await db.from("companies").select("id, name, domain, created_at, updated_at").eq("id", id).single(), "Company not found");
  const contacts = must<Row[]>(await db.from("contacts").select("id, full_name, email, title").eq("company_id", id).order("full_name"));
  const ids = contacts.map((c) => c.id);
  const tickets = ids.length
    ? must(await db.from("tickets").select("id, ticket_number, subject, status").in("contact_id", ids).in("status", UNRESOLVED).order("created_at", { ascending: false }).limit(50))
    : [];
  const history = must(await db.from("audit_log").select("id, action, actor_id, before, after, created_at").eq("entity", "company").eq("entity_id", id).order("created_at", { ascending: false }).limit(50));
  return { company, contacts, tickets, history };
});

// PATCH /api/companies/:id {name?, domain?}
export const PATCH = route<P>(async (req, ctx, { id }) => {
  uuid(id, "Company", { required: true });
  const b = await readJson(req);
  const before = must(await ctx.db.from("companies").select("*").eq("id", id).single(), "Company not found") as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  if ("name" in b) patch.name = text(b.name, "Name", { required: true, max: 200 });
  if ("domain" in b) patch.domain = text(b.domain, "Domain", { max: 200 });
  const d = diff(before, patch);
  if (!d.changed) return before;
  const { data, error } = await ctx.db.from("companies").update(patch).eq("id", id).select("*").single();
  if (error?.code === "23505") throw new HttpError(409, "A company with that name already exists");
  if (error) throw new HttpError(400, error.message);
  if ("name" in d.after) await ctx.db.from("contacts").update({ company: patch.name }).eq("company_id", id);
  await audit(ctx, "company", id, "update", d.before, d.after);
  return data;
});

// DELETE /api/companies/:id (admins) — contacts are kept, unlinked
export const DELETE = route<P>(async (_req, ctx, { id }) => {
  uuid(id, "Company", { required: true });
  const before = must(await ctx.db.from("companies").select("*").eq("id", id).single(), "Company not found");
  const { data } = await ctx.db.from("companies").delete().eq("id", id).select("id");
  if (!data?.length) throw new HttpError(403, "Only admins can delete companies");
  await ctx.db.from("contacts").update({ company: null }).is("company_id", null).eq("company", before.name);
  await audit(ctx, "company", id, "delete", before, null);
  return { ok: true };
});
