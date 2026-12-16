import { route, readJson, uuid, HttpError } from "@/lib/api";

// POST /api/notifications/read {ids?: []} — marks mine as read (all when no ids)
export const POST = route(async (req, { db, me }) => {
  const b = await readJson<{ ids?: unknown[] }>(req).catch(() => ({ ids: undefined }));
  let q = db.from("notifications").update({ is_read: true }).eq("recipient_profile_id", me.id).eq("is_read", false);
  if (Array.isArray(b.ids) && b.ids.length) q = q.in("id", b.ids.map((v) => uuid(v, "Notification", { required: true })!));
  const { error } = await q;
  if (error) throw new HttpError(400, error.message);
  return { ok: true };
});
