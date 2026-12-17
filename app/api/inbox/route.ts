import { route, readJson, text, requireAdmin, audit, isEmail, HttpError } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { composioExecute, keyHeader } from "@/lib/composio";
import { inboxFor } from "@/lib/inbox";

// GET /api/inbox — this organization's email inbox (never the API key)
export const GET = route(async (_req, { me }) => {
  const inbox = await inboxFor(me.org_id);
  return inbox ? { connected: true, email: inbox.email, serverManaged: inbox.fromEnv, account_id: inbox.fromEnv ? null : inbox.accountId } : { connected: false };
});

// POST /api/inbox {email, api_key} (admins) — connects a Gmail inbox through the organization's own Composio
// account: finds the Gmail connection for that address with the key, checks it with Gmail, then saves it.
// New mail only, from now on.
export const POST = route(async (req, ctx) => {
  requireAdmin(ctx);
  const existing = await inboxFor(ctx.me.org_id);
  if (existing?.fromEnv) throw new HttpError(400, "This organization's inbox is set up on the server");
  const b = await readJson(req);
  const email = text(b.email, "Gmail address", { required: true, max: 200 })!.trim().toLowerCase();
  if (!isEmail(email)) throw new HttpError(400, "Gmail address is not valid");
  const apiKey = text(b.api_key, "Composio API key", { required: true, max: 200 })!.trim();

  // The account's active Gmail connections; the one whose mailbox is this address is used.
  const res = await fetch("https://backend.composio.dev/api/v3/connected_accounts?toolkit_slugs=gmail&statuses=ACTIVE&limit=50", { headers: keyHeader(apiKey) });
  if (res.status === 401 || res.status === 403) throw new HttpError(400, `Composio didn't accept that API key (${res.status}: ${(await res.text()).slice(0, 200)})`);
  if (!res.ok) throw new HttpError(502, `Composio answered ${res.status}; try again in a minute`);
  const items = ((await res.json())?.items ?? []) as { id: string; user_id: string }[];
  if (!items.length) {
    // Say what the project does have, so the fix is clear.
    const all = await fetch("https://backend.composio.dev/api/v3/connected_accounts?limit=50", { headers: keyHeader(apiKey) }).then((r) => r.json()).catch(() => null);
    const rows = (all?.items ?? []) as { status?: string; toolkit?: { slug?: string } }[];
    const gmail = rows.filter((a) => a.toolkit?.slug === "gmail").map((a) => a.status ?? "unknown");
    const apps = [...new Set(rows.map((a) => a.toolkit?.slug).filter(Boolean))];
    throw new HttpError(400, gmail.length
      ? `This key's Composio project has Gmail, but not active (${gmail.join(", ")}). Reconnect Gmail in that project.`
      : `This key's Composio project has no Gmail connection${apps.length ? ` (it has: ${apps.join(", ")})` : " (it has no connected apps at all)"}. Your Gmail is connected in a different project, or in Composio Connect: connect Gmail in this key's project on platform.composio.dev.`);
  }
  let creds: { apiKey: string; accountId: string; userId: string } | null = null;
  const seen: string[] = [];
  for (const a of items) {
    const c = { apiKey, accountId: a.id, userId: a.user_id };
    const p = await composioExecute("GMAIL_GET_PROFILE", { user_id: "me" }, c).catch(() => null);
    const addr = String(p?.emailAddress ?? "").toLowerCase();
    if (addr === email) { creds = c; break; }
    if (addr) seen.push(addr);
  }
  if (!creds) throw new HttpError(400, seen.length ? `${email} isn't connected in that Composio account (it has: ${seen.join(", ")})` : `${email} isn't connected in that Composio account`);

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
