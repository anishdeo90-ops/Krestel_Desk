import { route, readJson, text, requireAdmin, audit, isEmail, HttpError } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { composioExecute } from "@/lib/composio";
import { inboxFor } from "@/lib/inbox";

// GET /api/inbox — this organization's email inbox (never the API key)
export const GET = route(async (_req, { me }) => {
  const inbox = await inboxFor(me.org_id);
  return inbox ? { connected: true, email: inbox.email, serverManaged: inbox.fromEnv, account_id: inbox.fromEnv ? null : inbox.accountId } : { connected: false };
});

// POST /api/inbox {email, api_key, account_id, user_id} (admins) — connects a Gmail inbox through the
// organization's own Composio account. Checked with Gmail before it is saved; new mail only, from now on.
export const POST = route(async (req, ctx) => {
  requireAdmin(ctx);
  const existing = await inboxFor(ctx.me.org_id);
  if (existing?.fromEnv) throw new HttpError(400, "This organization's inbox is set up on the server");
  const b = await readJson(req);
  const email = text(b.email, "Gmail address", { required: true, max: 200 })!.trim().toLowerCase();
  if (!isEmail(email)) throw new HttpError(400, "Gmail address is not valid");
  const creds = {
    apiKey: text(b.api_key, "Composio API key", { required: true, max: 200 })!.trim(),
    accountId: text(b.account_id, "Connected account ID", { required: true, max: 100 })!.trim(),
    userId: text(b.user_id, "User ID", { required: true, max: 200 })!.trim(),
  };
  if (!/^ca_[\w-]+$/.test(creds.accountId)) throw new HttpError(400, "The connected account ID starts with ca_");

  let profile: { emailAddress?: string };
  try {
    profile = await composioExecute("GMAIL_GET_PROFILE", { user_id: "me" }, creds);
  } catch (e) {
    throw new HttpError(400, `Composio refused these details: ${e instanceof Error ? e.message.slice(0, 300) : "unknown error"}`);
  }
  const actual = String(profile?.emailAddress ?? "").toLowerCase();
  if (actual !== email) throw new HttpError(400, actual ? `That connection is ${actual}, not ${email}` : "Composio didn't say which Gmail this connection is");

  const { error } = await createAdminClient().from("org_inboxes").upsert({
    org_id: ctx.me.org_id, email, composio_api_key: creds.apiKey, connected_account_id: creds.accountId, composio_user_id: creds.userId,
    last_internal_date: Date.now(), last_synced_at: null, created_by: ctx.me.id,
  });
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "inbox", ctx.me.org_id, existing ? "reconnect" : "connect", existing ? { email: existing.email } : null, { email, account_id: creds.accountId });
  return { connected: true, email };
});

// DELETE /api/inbox (admins) — stops reading and sending through this organization's inbox; tickets stay
export const DELETE = route(async (_req, ctx) => {
  requireAdmin(ctx);
  const existing = await inboxFor(ctx.me.org_id);
  if (!existing) return { ok: true };
  if (existing.fromEnv) throw new HttpError(400, "This organization's inbox is set up on the server");
  await createAdminClient().from("org_inboxes").delete().eq("org_id", ctx.me.org_id);
  await audit(ctx, "inbox", ctx.me.org_id, "disconnect", { email: existing.email }, null);
  return { ok: true };
});
