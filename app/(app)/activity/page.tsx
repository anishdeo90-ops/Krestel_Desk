"use client";
// Activity log: every change anyone made, newest first, with links back to the record.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useApi, Icon, Loading, ErrorBox, qs, type Any } from "@/components/kit";
import { useUI, useTitle } from "@/components/shell";
import { HistoryRow } from "@/components/records";

const ENTITIES: Record<string, string> = {
  ticket: "Tickets", contact: "Contacts", company: "Companies", article: "Articles", ai_agent: "AI agents", ai_workflow: "AI workflows",
  agent: "Team", group: "Groups", ticket_type: "Ticket types", sla_policy: "SLA policies",
};

function href(r: Any): string | null {
  if (r.entity_id === "*" || r.action === "delete") return null;
  switch (r.entity) {
    case "ticket": return `/tickets/${r.entity_id}`;
    case "contact": return `/contacts?open=${r.entity_id}`;
    case "company": return `/companies?open=${r.entity_id}`;
    case "article": return `/kb/${r.entity_id}`;
    case "ai_agent": return `/ai/${r.entity_id}/overview`;
    case "ai_workflow": return r.after?.agent_id ? `/ai/${r.after.agent_id}/workflows/${r.entity_id}` : null;
    case "agent": case "group": case "ticket_type": case "sla_policy": return "/settings";
    default: return null;
  }
}

export default function Activity() {
  const sp = useSearchParams();
  const router = useRouter();
  const { lookups: l, version } = useUI();
  const params = Object.fromEntries(sp.entries());
  const page = Number(params.page) || 0;
  const d = useApi<{ rows: Any[]; total: number; perPage: number }>(`/api/audit${qs({ ...params, v: version })}`);
  useTitle(<><span className="t">Activity log</span>{d.data ? <span className="count">{d.data.total}</span> : null}</>, [d.data?.total]);
  const go = (patch: Record<string, string | number | null>) => router.push(`/activity${qs({ ...params, page: null, ...patch })}`);
  const per = d.data?.perPage ?? 50, total = d.data?.total ?? 0;

  return (
    <div className="card">
      <div className="toolbar">
        <label className="row small muted">Record
          <select style={{ width: "auto" }} value={params.entity ?? ""} onChange={(e) => go({ entity: e.target.value, entity_id: null })}>
            <option value="">Everything</option>{Object.entries(ENTITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="row small muted">By
          <select style={{ width: "auto" }} value={params.actor ?? ""} onChange={(e) => go({ actor: e.target.value })}>
            <option value="">Anyone</option>{l?.agents.map((a) => <option key={a.id} value={a.id}>{a.full_name || a.email}</option>)}</select></label>
        {params.entity_id ? <button className="btn sm ghost" onClick={() => go({ entity_id: null })}>Showing one record — clear</button> : null}
        <div className="pager">
          <span className="small muted">{total ? page * per + 1 : 0}–{page * per + (d.data?.rows.length ?? 0)} of {total}</span>
          <button className="icon-btn bordered" aria-label="Previous page" disabled={!page} onClick={() => go({ page: page - 1 })}><Icon name="left" /></button>
          <button className="icon-btn bordered" aria-label="Next page" disabled={(page + 1) * per >= total} onClick={() => go({ page: page + 1 })}><Icon name="right" /></button>
        </div>
      </div>
      {d.error ? <ErrorBox error={d.error} retry={d.reload} /> : !d.data ? <Loading rows={8} /> : d.data.rows.length ? (
        <div className="pad"><div className="timeline">
          {d.data.rows.map((r) => { const h = href(r);
            const label = r.after?.subject ?? r.after?.title ?? r.after?.name ?? r.after?.full_name ?? r.before?.subject ?? r.before?.title ?? r.before?.name ?? r.before?.full_name;
            return (
              <div key={r.id} style={{ padding: "8px 0" }}>
                <span className="badge b-grey" style={{ marginRight: 6 }}>{ENTITIES[r.entity] ?? r.entity}</span>
                {h ? <Link href={h}>{label ?? "Open record"}</Link> : <span>{label ?? (r.entity_id === "*" ? "Many records" : "Deleted record")}</span>}
                {r.entity_id !== "*" ? <button className="linkish small" style={{ marginLeft: 8 }} onClick={() => go({ entity: r.entity, entity_id: r.entity_id })}>history</button> : null}
                <HistoryRow r={r} lookups={l} />
              </div>
            ); })}
        </div></div>
      ) : <div className="empty"><h2>No activity yet</h2><p>Changes anyone makes show up here.</p></div>}
    </div>
  );
}
