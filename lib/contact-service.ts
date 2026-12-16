import { HttpError, isEmail, text, uuid, type Ctx } from "@/lib/api";

export const CONTACT_COLUMNS = "id, full_name, email, phone, title, is_vip, company_id, created_at, updated_at, companies(id, name), tickets(count)";

/** Validates contact fields from a request body (only the keys present). */
export function contactFields(b: Record<string, unknown>, creating: boolean) {
  const out: Record<string, unknown> = {};
  if (creating || "full_name" in b) out.full_name = text(b.full_name, "Name", { required: true, max: 200 });
  if (creating || "email" in b) {
    const email = text(b.email, "Email", { required: true, max: 200 })!.toLowerCase();
    if (!isEmail(email)) throw new HttpError(400, "Email is not valid");
    out.email = email;
  }
  if ("phone" in b) out.phone = text(b.phone, "Phone", { max: 50 });
  if ("title" in b) out.title = text(b.title, "Job title", { max: 120 });
  if ("is_vip" in b) out.is_vip = !!b.is_vip;
  if ("company_id" in b) out.company_id = uuid(b.company_id, "Company");
  return out;
}

/** Keeps the legacy free-text `company` column in step with company_id. */
export async function withCompanyName(ctx: Ctx, f: Record<string, unknown>) {
  if (!("company_id" in f)) return f;
  if (!f.company_id) return { ...f, company: null };
  const { data } = await ctx.db.from("companies").select("name").eq("id", f.company_id).single();
  if (!data) throw new HttpError(400, "Company not found");
  return { ...f, company: data.name };
}

export function dupeEmail(error: { code?: string; message: string } | null) {
  if (error?.code === "23505") throw new HttpError(409, "Another contact already uses that email");
  if (error) throw new HttpError(400, error.message);
}
