import { route, must } from "@/lib/api";

// GET /api/notifications — my latest 50 + unread count
export const GET = route(async (_req, { db, me }) => {
  const [rows, unread] = await Promise.all([
    db.from("notifications").select("id, ticket_id, type, title, body, is_read, created_at")
      .eq("recipient_profile_id", me.id).order("created_at", { ascending: false }).limit(50),
    db.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_profile_id", me.id).eq("is_read", false),
  ]);
  return { rows: must(rows), unread: unread.count ?? 0 };
});
