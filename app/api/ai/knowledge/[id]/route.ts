import { route, audit, must, uuid, HttpError } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/ai/knowledge/:id — full text of one source (and a download link for files)
export const GET = route<{ id: string }>(async (_req, { db }, { id }) => {
  uuid(id, "Knowledge", { required: true });
  const k = must(await db.from("ai_knowledge").select("*").eq("id", id).single(), "Not found");
  const download = k.storage_path
    ? (await createAdminClient().storage.from("knowledge").createSignedUrl(k.storage_path, 300)).data?.signedUrl ?? null
    : null;
  return { ...k, download };
});

// DELETE /api/ai/knowledge/:id
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  uuid(id, "Knowledge", { required: true });
  const k = must(await ctx.db.from("ai_knowledge").select("id, agent_id, kind, title, storage_path").eq("id", id).single(), "Not found");
  const { data } = await ctx.db.from("ai_knowledge").delete().eq("id", id).select("id");
  if (!data?.length) throw new HttpError(403, "You can't remove this");
  if (k.storage_path) await createAdminClient().storage.from("knowledge").remove([k.storage_path]);
  await audit(ctx, "ai_agent", k.agent_id, "knowledge_remove", { knowledge_id: id, kind: k.kind, title: k.title }, null);
  return { ok: true };
});
