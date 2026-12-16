import { route, HttpError, requireAdmin, audit, text } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { shopSettings, fetchToken, SHOP_DOMAIN } from "@/lib/shopify";

// GET /api/shopify — is a store connected? (never returns the secret or token)
export const GET = route(async (_req, { me }) => {
  const s = await shopSettings(me.org_id);
  return { connected: !!s, shop: s?.shop_domain ?? null, client_id: s ? `${s.client_id.slice(0, 6)}…` : null };
});

// POST /api/shopify {shop, client_id, client_secret} — admin: connect (checked against Shopify before saving)
export const POST = route(async (req, ctx) => {
  requireAdmin(ctx);
  const b = await req.json().catch(() => ({}));
  const shop = text(b.shop, "Store domain", { required: true, max: 120 })!.toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!SHOP_DOMAIN.test(shop)) throw new HttpError(400, "Store domain must look like your-store.myshopify.com");
  const clientId = text(b.client_id, "Client ID", { required: true, max: 200 })!;
  const clientSecret = text(b.client_secret, "Client secret", { required: true, max: 500 })!;
  const t = await fetchToken(shop, clientId, clientSecret);
  const { error } = await createAdminClient().from("shopify_settings").upsert({
    org_id: ctx.me.org_id, shop_domain: shop, client_id: clientId, client_secret: clientSecret,
    access_token: t.token, token_expires_at: t.expiresAt, updated_at: new Date().toISOString(),
  });
  if (error) throw new HttpError(500, error.message);
  await audit(ctx, "shopify", ctx.me.org_id, "connect", null, { shop, scope: t.scope });
  return { connected: true, shop, scope: t.scope };
});

// DELETE /api/shopify — admin: disconnect
export const DELETE = route(async (_req, ctx) => {
  requireAdmin(ctx);
  await createAdminClient().from("shopify_settings").delete().eq("org_id", ctx.me.org_id);
  await audit(ctx, "shopify", ctx.me.org_id, "disconnect");
  return { connected: false };
});
