import { route, readJson, text, uuid, must, HttpError } from "@/lib/api";
import { converse, conversationMessages } from "@/lib/ai-engine";

type P = { id: string };

// GET /api/ai/conversations/:id — transcript
export const GET = route<P>(async (_req, { db }, { id }) => {
  uuid(id, "Conversation", { required: true });
  const conv = must(await db.from("ai_conversations").select("*").eq("id", id).single(), "Conversation not found");
  return { conversation: conv, messages: await conversationMessages(db, id) };
});

// POST /api/ai/conversations/:id {text} — send a message as the customer
export const POST = route<P>(async (req, { db }, { id }) => {
  uuid(id, "Conversation", { required: true });
  const msg = text((await readJson(req)).text, "Message", { required: true, max: 2000 })!;
  try {
    await converse(db, id, msg);
  } catch (e) {
    throw new HttpError(400, e instanceof Error ? e.message : "Chat failed");
  }
  const conv = must(await db.from("ai_conversations").select("*").eq("id", id).single());
  return { conversation: conv, messages: await conversationMessages(db, id) };
});
