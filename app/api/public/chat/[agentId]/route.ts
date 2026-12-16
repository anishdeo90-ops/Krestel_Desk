import { NextResponse } from "next/server";
import { errorResponse, HttpError, readJson, text, isEmail } from "@/lib/api";
import { liveAgent } from "@/lib/public-chat";
import { createAdminClient } from "@/lib/supabase/admin";
import { startConversation, conversationMessages } from "@/lib/ai-engine";

type P = { params: Promise<{ agentId: string }> };

// GET /api/public/chat/:agentId — name and avatar for the chat header (no login)
export async function GET(_req: Request, { params }: P) {
  try {
    const a = await liveAgent((await params).agentId);
    return NextResponse.json({ displayName: a.config.displayName, avatar: a.config.avatar });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST /api/public/chat/:agentId {name, email} — a website visitor starts a chat
export async function POST(req: Request, { params }: P) {
  try {
    const a = await liveAgent((await params).agentId);
    const b = await readJson(req);
    const name = text(b.name, "Name", { required: true, max: 100 });
    const email = text(b.email, "Email", { required: true, max: 200 })!.toLowerCase();
    if (!isEmail(email)) throw new HttpError(400, "Please enter a valid email");
    const db = createAdminClient();
    const id = await startConversation(db, a.id, { channel: "web", visitor_name: name, visitor_email: email });
    return NextResponse.json({ id, messages: await conversationMessages(db, id) });
  } catch (e) {
    return errorResponse(e);
  }
}
