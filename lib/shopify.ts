// Shopify Admin API for one organization's store (server-only). The app is a Dev Dashboard
// app installed on the store; it gets short-lived tokens with the client-credentials grant.
import { createAdminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/api";

const API_VERSION = "2026-07";
export const SHOP_DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

type Settings = { org_id: string; shop_domain: string; client_id: string; client_secret: string; access_token: string | null; token_expires_at: string | null };

const SHOPIFY_HINTS: Record<string, string> = {
  application_cannot_be_found: "The Client ID is wrong, or the app was deleted. Copy it again from the Dev Dashboard.",
  invalid_client: "The Client secret doesn't match this app. Copy it again (or the new one if it was rotated).",
  app_not_installed: "The app isn't installed on this store yet. In the Dev Dashboard, release a version and install it on the store.",
  shop_not_permitted: "This app belongs to a different Shopify organization than the store. Create the app from the Dev Dashboard of the organization that owns the store.",
};

/** Asks Shopify for a fresh access token; throws a readable error when the details are wrong. */
export async function fetchToken(shop: string, clientId: string, clientSecret: string) {
  const r = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: clientId, client_secret: clientSecret }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await r.text();
  let j: Record<string, any> = {};
  try { j = JSON.parse(body); } catch { /* Shopify answers OAuth errors with an HTML page */ }
  if (!r.ok || !j.access_token) {
    const code = j.error_description ?? j.error ?? j.errors ?? body.match(/<title>[^<]*?(?:error\s+)?([a-z_]+)\s*<\/title>/i)?.[1] ?? `HTTP ${r.status}`;
    throw new HttpError(400, `Shopify refused the connection: ${code}. ${SHOPIFY_HINTS[code] ?? "Check the store domain, Client ID and secret."}`);
  }
  return { token: j.access_token as string, scope: (j.scope as string) ?? "", expiresAt: new Date(Date.now() + ((j.expires_in ?? 86399) - 300) * 1000).toISOString() };
}

export async function shopSettings(orgId: string) {
  const { data } = await createAdminClient().from("shopify_settings").select("*").eq("org_id", orgId).maybeSingle();
  return data as Settings | null;
}

/** Runs a GraphQL Admin query for the org's store, refreshing the token when it has expired. */
export async function shopifyQuery(s: Settings, query: string, variables: Record<string, unknown> = {}) {
  let token = s.access_token;
  if (!token || !s.token_expires_at || Date.parse(s.token_expires_at) < Date.now()) {
    const t = await fetchToken(s.shop_domain, s.client_id, s.client_secret);
    token = t.token;
    await createAdminClient().from("shopify_settings").update({ access_token: t.token, token_expires_at: t.expiresAt }).eq("org_id", s.org_id);
  }
  const r = await fetch(`https://${s.shop_domain}/admin/api/${API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors) throw new HttpError(502, `Shopify error: ${JSON.stringify(j.errors ?? r.status).slice(0, 300)}`);
  return j.data;
}

const ORDER_FIELDS = `id name createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus
  totalPriceSet { shopMoney { amount currencyCode } }
  lineItems(first: 20) { nodes { title variantTitle quantity sku } }
  fulfillments(first: 5) { displayStatus trackingInfo(first: 3) { company number url } }
  returns(first: 5) { nodes { name status } }
  refunds(first: 5) { createdAt totalRefundedSet { shopMoney { amount currencyCode } } }
  shippingAddress { city province zip }`;

/** Orders for a ticket: the order numbers quoted in its emails first, then the customer's latest orders. */
export async function ordersFor(s: Settings, orderNumbers: string[], email: string | null) {
  const q = (v: string) => `"${v.replace(/["\\]/g, "")}"`;
  const parts = [...orderNumbers.map((n) => `name:${q(`#${n}`)}`), ...(email ? [`email:${q(email)}`] : [])];
  if (!parts.length) return [];
  const data = await shopifyQuery(s, `query($q: String!) { orders(first: 10, query: $q, sortKey: CREATED_AT, reverse: true) { nodes { ${ORDER_FIELDS} } } }`, { q: parts.join(" OR ") });
  const handle = s.shop_domain.replace(".myshopify.com", "");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (data?.orders?.nodes ?? []).map((o: any) => ({
    ...o,
    adminUrl: `https://admin.shopify.com/store/${handle}/orders/${String(o.id).split("/").pop()}`,
    mentioned: orderNumbers.includes(String(o.name).replace(/^#/, "").toUpperCase()),
  }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return rows.sort((a: any, b: any) => Number(b.mentioned) - Number(a.mentioned));
}
