import { route, uuid, HttpError } from "@/lib/api";
import { startConversation, conversationMessages } from "@/lib/ai-engine";

// POST /api/ai/agents/:id/conversations — start a staff test chat
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  uuid(id, "AI agent", { required: true });
  try {
    const convId = await startConversation(ctx.db, id, { channel: "test", started_by: ctx.me.id });
    return { id: convId, messages: await conversationMessages(ctx.db, convId) };
  } catch (e) {
    throw new HttpError(400, e instanceof Error ? e.message : "Could not start the chat");
  }
});
