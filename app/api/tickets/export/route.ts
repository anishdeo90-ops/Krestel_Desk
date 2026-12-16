import { route, csvResponse, audit } from "@/lib/api";
import { ticketQuery } from "@/lib/ticket-query";

// GET /api/tickets/export?<same filters as the list> -> CSV of every matching ticket
export const GET = route(async (req, ctx) => {
  const sp = new URL(req.url).searchParams;
  const { rows } = await ticketQuery(ctx, sp, { paged: false });
  const { data: people } = await ctx.db.from("profiles").select("id, full_name, email");
  const name = (id: string | null) => people?.find((p) => p.id === id)?.full_name ?? "";
  type R = Record<string, unknown> & { contacts?: { full_name?: string; email?: string } | null; groups?: { name?: string } | null; ticket_types?: { name?: string } | null };
  await audit(ctx, "ticket", "*", "export", null, { filters: Object.fromEntries(sp), rows: rows.length });
  return csvResponse(`tickets-${new Date().toISOString().slice(0, 10)}.csv`, [
    ["Number", "Subject", "Status", "Priority", "Source", "Contact", "Email", "Agent", "Group", "Type", "Created", "First response due", "First responded", "Resolution due", "Resolved"],
    ...(rows as unknown as R[]).map((t) => [
      t.ticket_number, t.subject, t.status, t.priority, t.channel, t.contacts?.full_name, t.contacts?.email,
      name(t.assignee_id as string | null), t.groups?.name, t.ticket_types?.name, t.created_at, t.first_response_due_at,
      t.first_responded_at, t.resolution_due_at, t.resolved_at,
    ]),
  ]);
});
