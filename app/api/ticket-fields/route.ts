import { route, readJson, text, oneOf, audit, must, requireAdmin, HttpError } from "@/lib/api";
import { FIELD_KINDS } from "@/lib/custom-fields";

const options = (v: unknown) => {
  const list = (Array.isArray(v) ? v : String(v ?? "").split(/\r?\n|,/)).map((x) => String(x).trim()).filter(Boolean);
  if (list.length > 100 || list.some((x) => x.length > 80)) throw new HttpError(400, "Up to 100 choices, each up to 80 characters");
  return [...new Set(list)];
};

// GET /api/ticket-fields — this organization's custom ticket fields
export const GET = route(async (_req, { db }) => ({ rows: must(await db.from("ticket_fields").select("id, label, kind, options, position").order("position").order("created_at")) }));

// POST /api/ticket-fields {label, kind, options?} (admins)
export const POST = route(async (req, ctx) => {
  requireAdmin(ctx);
  const b = await readJson(req);
  const kind = oneOf(b.kind, "Field type", FIELD_KINDS);
  const row = { label: text(b.label, "Field name", { required: true, max: 60 })!, kind, options: kind === "dropdown" ? options(b.options) : [] };
  if (kind === "dropdown" && !row.options.length) throw new HttpError(400, "A dropdown needs at least one choice");
  const { data, error } = await ctx.db.from("ticket_fields").insert(row).select("id, label, kind, options, position").single();
  if (error?.code === "23505") throw new HttpError(409, "A field with that name already exists");
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "ticket_field", data.id, "create", null, row);
  return data;
});
