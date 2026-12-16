// AI agent conversations: shared by the staff "Test" chat and the public
// website chat. Every message is stored; a handover creates a real ticket.
import type { SupabaseClient } from "@supabase/supabase-js";
import { pickAnswer, type Knowledge, type Workflow } from "@/lib/matcher";
import { createTicket } from "@/lib/ticket-service";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

export type AgentConfig = {
  languages: string[]; tone: string; length: string; fallback: string;
  handoffAfter: number; handoffMsg: string; displayName: string; avatar: string;
};

export const AGENT_COLUMNS = "id, org_id, name, active, context, instructions, config, channels, created_by, created_at, updated_at";

type Conv = {
  id: string; agent_id: string; channel: "test" | "web"; misses: number; handed_over: boolean;
  ticket_id: string | null; visitor_name: string | null; visitor_email: string | null; started_by: string | null;
};

async function say(db: Db, conversation_id: string, role: "user" | "bot" | "system", body: string, source?: unknown) {
  const { error } = await db.from("ai_messages").insert({ conversation_id, role, body, source: source ?? null });
  if (error) throw new Error(error.message);
}

export async function startConversation(db: Db, agentId: string, opts: { channel: "test" | "web"; started_by?: string | null; visitor_name?: string | null; visitor_email?: string | null }) {
  const { data: agent, error } = await db.from("ai_agents").select("config").eq("id", agentId).single();
  if (error || !agent) throw new Error("AI agent not found");
  const { data: conv, error: e2 } = await db.from("ai_conversations").insert({
    agent_id: agentId, channel: opts.channel, started_by: opts.started_by ?? null,
    visitor_name: opts.visitor_name ?? null, visitor_email: opts.visitor_email ?? null,
  }).select("id").single();
  if (e2 || !conv) throw new Error(e2?.message ?? "Could not start the chat");
  const cfg = agent.config as AgentConfig;
  await say(db, conv.id, "bot", `Hi, I'm ${cfg.displayName}. How can I help?`);
  return conv.id as string;
}

export async function conversationMessages(db: Db, id: string) {
  const { data } = await db.from("ai_messages").select("id, role, body, source, created_at").eq("conversation_id", id).order("id");
  return data ?? [];
}

/** Handles one customer message and stores everything that's said back. */
export async function converse(db: Db, conversationId: string, text: string) {
  const { data: conv } = await db.from("ai_conversations").select("*").eq("id", conversationId).single<Conv>();
  if (!conv) throw new Error("Conversation not found");
  const { data: agent } = await db.from("ai_agents").select(AGENT_COLUMNS).eq("id", conv.agent_id).single();
  if (!agent) throw new Error("AI agent not found");
  const cfg = agent.config as AgentConfig;

  await say(db, conv.id, "user", text);

  // Already with a person: the message goes onto the ticket instead.
  if (conv.handed_over) {
    if (conv.ticket_id) {
      await db.from("messages").insert({ ticket_id: conv.ticket_id, direction: "inbound", from_email: conv.visitor_email, body_text: text, sent_at: new Date().toISOString() });
      await db.from("tickets").update({ last_customer_msg_at: new Date().toISOString() }).eq("id", conv.ticket_id);
    }
    await say(db, conv.id, "system", "Added to your ticket — our team will reply.");
    return;
  }

  const [{ data: k }, { data: wf }] = await Promise.all([
    db.from("ai_knowledge").select("id, kind, title, content").eq("agent_id", agent.id).eq("status", "ready"),
    db.from("ai_workflows").select("id, name, trigger, steps").eq("agent_id", agent.id).eq("status", "live"),
  ]);
  const answer = pickAnswer(text, (k ?? []) as Knowledge[], (wf ?? []) as Workflow[]);

  if (!answer) {
    const misses = conv.misses + 1;
    await db.from("ai_conversations").update({ misses }).eq("id", conv.id);
    if (misses >= Number(cfg.handoffAfter || 2)) return handover(db, conv, agent.org_id, agent.name, cfg, cfg.handoffMsg);
    await say(db, conv.id, "bot", cfg.fallback, { kind: "fallback" });
    return;
  }
  await db.from("ai_conversations").update({ misses: 0 }).eq("id", conv.id);

  if (answer.kind === "text") {
    await say(db, conv.id, "bot", answer.text, answer.source);
    return;
  }
  const w = answer.workflow;
  await say(db, conv.id, "system", `Workflow: ${w.name}`, { kind: "workflow", id: w.id, title: w.name });
  for (const s of w.steps) {
    if (s.type === "handoff") return handover(db, conv, agent.org_id, agent.name, cfg, s.text || cfg.handoffMsg);
    if (s.type === "collect" || s.type === "respond") await say(db, conv.id, "bot", s.text, { kind: "workflow", id: w.id, title: w.name });
    else if (s.type === "api") await say(db, conv.id, "system", `Step not run — no API connection set up for: ${s.text}`);
    else if (s.type === "cond") await say(db, conv.id, "system", `Condition to check: ${s.text}`);
  }
}

async function handover(db: Db, conv: Conv, orgId: string, agentName: string, cfg: AgentConfig, message: string) {
  await say(db, conv.id, "bot", message, { kind: "handoff" });

  // The customer: the website visitor, or for test chats the staff member testing.
  let email = conv.visitor_email, name = conv.visitor_name;
  if (!email && conv.started_by) {
    const { data: p } = await db.from("profiles").select("email, full_name").eq("id", conv.started_by).single();
    email = p?.email ?? null;
    name = `${p?.full_name ?? "Staff"} (test chat)`;
  }
  if (!email) {
    await db.from("ai_conversations").update({ handed_over: true }).eq("id", conv.id);
    await say(db, conv.id, "system", "Handed over, but no email address was given, so no ticket was created.");
    return;
  }
  let { data: contact } = await db.from("contacts").select("id").eq("org_id", orgId).eq("email", email.toLowerCase()).maybeSingle();
  if (!contact) contact = (await db.from("contacts").insert({ org_id: orgId, email: email.toLowerCase(), full_name: name || email }).select("id").single()).data;
  if (!contact) throw new Error("Could not create the contact for this chat");

  const log = await conversationMessages(db, conv.id);
  const first = log.find((m) => m.role === "user")?.body ?? "Chat";
  const transcript = log.map((m) => `${m.role === "user" ? "Customer" : m.role === "bot" ? cfg.displayName : "·"}: ${m.body}`).join("\n");
  const t = await createTicket(db, {
    subject: `Chat with ${agentName}: ${first.slice(0, 80)}`,
    body: `${transcript}\n\n(Conversation ${conv.id}, ${conv.channel === "test" ? "test chat" : "website chat"})`,
    contact_id: contact.id, channel: "chat", created_by: conv.started_by, from_email: email, org_id: orgId,
  });
  await db.from("ai_conversations").update({ handed_over: true, ticket_id: t.id }).eq("id", conv.id);
  await say(db, conv.id, "system", `Ticket #${t.ticket_number} created for our team.`, { kind: "ticket", id: t.id, title: `#${t.ticket_number}` });
}
