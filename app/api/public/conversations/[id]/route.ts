import { NextResponse } from "next/server";
import { errorResponse, HttpError, readJson, text, uuid } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { converse, conversationMessages } from "@/lib/ai-engine";
import { liveAgent } from "@/lib/public-chat";

type P = { params: Promise<{ id: string }> };
const MAX_USER_MESSAGES = 60; // ponytail: per-conversation cap only; add per-IP rate limiting before exposing publicly

async function webConversation(id: string) {
  uuid(id, "Conversation", { required: true });
  const { data } = await createAdminClient().from("ai_conversations").select("id, agent_id, channel, handed_over").eq("id", id).maybeSingle();
  if (!data || data.channel !== "web") throw new HttpError(404, "Conversation not found");
  await liveAgent(data.agent_id);
  return data;
}

// GET /api/public/conversations/:id — transcript (the id is the visitor's secret)
export async function GET(_req: Request, { params }: P) {
  try {
    const c = await webConversation((await params).id);
    return NextResponse.json({ handedOver: c.handed_over, messages: await conversationMessages(createAdminClient(), c.id) });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/public/conversations/:id {text}
export async function POST(req: Request, { params }: P) {
  try {
    const c = await webConversation((await params).id);
    const msg = text((await readJson(req)).text, "Message", { required: true, max: 2000 })!;
    const db = createAdminClient();
    const { count } = await db.from("ai_messages").select("id", { count: "exact", head: true }).eq("conversation_id", c.id).eq("role", "user");
    if ((count ?? 0) >= MAX_USER_MESSAGES) throw new HttpError(429, "This chat has reached its message limit — please email us instead");
    await converse(db, c.id, msg);
    const { data } = await db.from("ai_conversations").select("handed_over").eq("id", c.id).single();
    return NextResponse.json({ handedOver: !!data?.handed_over, messages: await conversationMessages(db, c.id) });
  } catch (e) {
    return errorResponse(e);
  }
}
