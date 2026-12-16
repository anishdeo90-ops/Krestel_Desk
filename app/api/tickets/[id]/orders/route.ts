import { route, must, uuid } from "@/lib/api";
import { shopSettings, ordersFor } from "@/lib/shopify";

// GET /api/tickets/:id/orders — the customer's Shopify orders for this ticket, live from the store
export const GET = route<{ id: string }>(async (_req, { db, me }, { id }) => {
  uuid(id, "Ticket", { required: true });
  const t = must(await db.from("tickets").select("order_numbers, contacts(email)").eq("id", id).single(), "Ticket not found");
  const s = await shopSettings(me.org_id);
  if (!s) return { connected: false, orders: [] };
  return { connected: true, orders: await ordersFor(s, t.order_numbers ?? [], t.contacts?.email ?? null) };
});
