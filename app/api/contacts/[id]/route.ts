import { route, readJson, audit, diff, must, uuid, HttpError } from "@/lib/api";
import { CONTACT_COLUMNS, contactFields, dupeEmail, withCompanyName } from "@/lib/contact-service";

type P = { id: string };

// GET /api/contacts/:id — contact, company, tickets, change history
export const GET = route<P>(async (_req, { db }, { id }) => {
  uuid(id, "Contact", { required: true });
  const contact = must(await db.from("contacts").select(CONTACT_COLUMNS).eq("id", id).single(), "Contact not found");
  const [tickets, history] = await Promise.all([
    db.from("tickets").select("id, ticket_number, subject, status, priority, created_at").eq("contact_id", id).order("created_at", { ascending: false }).limit(100),
    db.from("audit_log").select("id, action, actor_id, before, after, created_at").eq("entity", "contact").eq("entity_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  return { contact, tickets: must(tickets), history: must(history) };
});

// PATCH /api/contacts/:id
export const PATCH = route<P>(async (req, ctx, { id }) => {
  uuid(id, "Contact", { required: true });
  const before = must(await ctx.db.from("contacts").select("*").eq("id", id).single(), "Contact not found") as Record<string, unknown>;
  const fields = await withCompanyName(ctx, contactFields(await readJson(req), false));
  const d = diff(before, fields);
  if (!d.changed) return must(await ctx.db.from("contacts").select(CONTACT_COLUMNS).eq("id", id).single());
  const { data, error } = await ctx.db.from("contacts").update(fields).eq("id", id).select(CONTACT_COLUMNS).single();
  dupeEmail(error);
  await audit(ctx, "contact", id, "update", d.before, d.after);
  return data;
});

// DELETE /api/contacts/:id — their tickets stay, without a contact
export const DELETE = route<P>(async (_req, ctx, { id }) => {
  uuid(id, "Contact", { required: true });
  const before = must(await ctx.db.from("contacts").select("*").eq("id", id).single(), "Contact not found");
  const { data } = await ctx.db.from("contacts").delete().eq("id", id).select("id");
  if (!data?.length) throw new HttpError(403, "You can't delete this contact");
  await audit(ctx, "contact", id, "delete", before, null);
  return { ok: true };
});
