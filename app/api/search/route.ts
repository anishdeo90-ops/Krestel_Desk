import { route } from "@/lib/api";

// GET /api/search?q — tickets, contacts, companies, articles
export const GET = route(async (req, { db }) => {
  const s = (new URL(req.url).searchParams.get("q") ?? "").replace(/[",()\\*%]/g, " ").trim().slice(0, 100);
  if (s.length < 2) return { tickets: [], contacts: [], companies: [], articles: [] };
  const n = Number(s.replace(/^#/, ""));
  const ticketOr = [`subject.ilike."*${s}*"`, ...(Number.isInteger(n) && n > 0 ? [`ticket_number.eq.${n}`, `external_ref.eq.${n}`] : []),
    ...(/^#?TR\d+$/i.test(s) ? [`order_numbers.cs.{${s.replace(/^#/, "").toUpperCase()}}`] : [])].join(",");
  const [tickets, contacts, companies, articles] = await Promise.all([
    db.from("tickets").select("id, ticket_number, subject, status").or(ticketOr).order("created_at", { ascending: false }).limit(8),
    db.from("contacts").select("id, full_name, email").or(`full_name.ilike."*${s}*",email.ilike."*${s}*"`).limit(6),
    db.from("companies").select("id, name").ilike("name", `%${s}%`).limit(5),
    db.from("articles").select("id, title, status").or(`title.ilike."*${s}*",body.ilike."*${s}*"`).limit(5),
  ]);
  return { tickets: tickets.data ?? [], contacts: contacts.data ?? [], companies: companies.data ?? [], articles: articles.data ?? [] };
});
