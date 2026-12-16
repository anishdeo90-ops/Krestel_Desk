import { route, readJson, text, oneOf, requireAdmin, audit, isEmail, HttpError } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/agents {full_name, email, password, role} (admins) — creates a login
export const POST = route(async (req, ctx) => {
  requireAdmin(ctx);
  const b = await readJson(req);
  const full_name = text(b.full_name, "Name", { required: true, max: 120 })!;
  const email = text(b.email, "Email", { required: true, max: 200 })!.toLowerCase();
  if (!isEmail(email)) throw new HttpError(400, "Email is not valid");
  const password = String(b.password ?? "");
  if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters");
  const role = oneOf(b.role ?? "agent", "Role", ["agent", "admin"] as const);

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, org_id: ctx.me.org_id } });
  if (error || !data.user) throw new HttpError(400, error?.message ?? "Could not create the login");
  // The handle_new_user trigger created the profile row; set name + role.
  await admin.from("profiles").update({ full_name, role, email, org_id: ctx.me.org_id }).eq("id", data.user.id);
  await audit(ctx, "agent", data.user.id, "create", null, { full_name, email, role });
  return { id: data.user.id };
});
