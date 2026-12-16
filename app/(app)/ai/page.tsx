"use client";

import Link from "next/link";
import { useApi, Icon, Loading, ErrorBox, Empty, plural, type Any } from "@/components/kit";
import { useUI, useTitle } from "@/components/shell";
import { NewAgentForm } from "@/components/forms";

export default function Agents() {
  const { version, modal } = useUI();
  const d = useApi<{ rows: Any[] }>(`/api/ai/agents?v=${version}`);
  useTitle(<span className="t">AI agents</span>);
  return (
    <div className="card pad">
      <div className="row between wrap" style={{ marginBottom: 20 }}>
        <div><h1>AI agents</h1><p className="muted" style={{ margin: "6px 0 0" }}>Assistants that answer customers from your knowledge, run workflows and hand over to your team.</p></div>
        <button className="btn primary" onClick={() => modal(<NewAgentForm />)}><Icon name="plus" />New AI agent</button>
      </div>
      {d.error ? <ErrorBox error={d.error} retry={d.reload} /> : !d.data ? <Loading rows={2} /> : d.data.rows.length ? (
        <div className="agents">
          {d.data.rows.map((g) => (
            <Link key={g.id} className="card agentcard" href={`/ai/${g.id}/overview`}>
              <div className="row"><div className="face">{g.config.avatar}</div>
                <div><h3>{g.name}</h3><span className={`badge ${g.active ? "b-live" : "b-grey"}`}>{g.active ? "Active" : "Inactive"}</span></div></div>
              <p className="small muted" style={{ margin: "14px 0 0" }}>{plural(g.ai_workflows?.[0]?.count ?? 0, "workflow")} · {plural(g.ai_knowledge?.[0]?.count ?? 0, "knowledge source")}</p>
            </Link>
          ))}
        </div>
      ) : <Empty icon="ai" title="No AI agents yet"><p>Create one to answer common questions and hand the rest to your team.</p></Empty>}
    </div>
  );
}
