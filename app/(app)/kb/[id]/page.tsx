"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { api, useApi, Icon, Loading, ErrorBox, Empty, type Any } from "@/components/kit";
import { useUI, useTitle } from "@/components/shell";
import { History } from "@/components/records";

export default function Article() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "new";
  const router = useRouter();
  const { act, version } = useUI();
  const d = useApi<Any>(isNew ? null : `/api/articles/${id}?v=${version}`);
  const list = useApi<{ rows: Any[] }>("/api/articles");
  const [busy, setBusy] = useState(false);
  useTitle(<><Link className="icon-btn" href="/kb" aria-label="Back to knowledge base"><Icon name="left" /></Link><span className="t">{isNew ? "New article" : "Edit article"}</span></>, [isNew]);

  if (d.error) return <div className="card"><Empty icon="kb" title="That article doesn't exist"><p>{d.error}</p><Link className="btn" href="/kb">Back</Link></Empty></div>;
  if (!isNew && !d.data) return <Loading />;
  const a = d.data?.article;
  const folders = [...new Set((list.data?.rows ?? []).map((x) => x.folder).filter(Boolean))] as string[];

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    const r = await act(() => isNew ? api("POST", "/api/articles", f) : api("PATCH", `/api/articles/${id}`, f), "Article saved");
    setBusy(false);
    if (r && isNew) router.replace(`/kb/${r.id}`);
  };
  const remove = async () => {
    const used = d.data.usedBy.length;
    if (!confirm(`Delete this article?${used ? ` It will also be removed from ${used} AI agent(s).` : ""} This can't be undone.`)) return;
    if (await act(() => api("DELETE", `/api/articles/${id}`), "Article deleted")) router.push("/kb");
  };

  return (
    <div style={{ maxWidth: 900 }}>
      <form className="card pad stack" onSubmit={save} key={a?.updated_at ?? "new"}>
        <label className="field">Title<input name="title" required maxLength={200} defaultValue={a?.title ?? ""} style={{ fontSize: 18, fontWeight: 600 }} /></label>
        <div className="grid2">
          <label className="field">Folder<input name="folder" list="folders" defaultValue={a?.folder ?? ""} placeholder="e.g. Billing" />
            <datalist id="folders">{folders.map((f) => <option key={f} value={f} />)}</datalist></label>
          <label className="field">Status<select name="status" defaultValue={a?.status ?? "draft"}>
            <option value="draft">Draft — only your team sees it</option>
            <option value="published">Published — usable in replies and by AI agents</option></select></label>
        </div>
        <label className="field">Article<textarea name="body" rows={14} required defaultValue={a?.body ?? ""} /></label>
        <div className="actions" style={{ justifyContent: "space-between" }}>
          {a ? <button type="button" className="btn danger" onClick={remove}><Icon name="trash" />Delete</button> : <span />}
          <div className="row"><Link className="btn" href="/kb">Cancel</Link><button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save article"}</button></div>
        </div>
      </form>
      {d.data ? (
        <div className="card pad" style={{ marginTop: 12 }}>
          <h3>Used by AI agents</h3>
          {d.data.usedBy.length
            ? d.data.usedBy.map((u: Any) => <div key={u.agent_id} style={{ padding: "4px 0" }}><Link href={`/ai/${u.agent_id}/knowledge`}>{u.ai_agents?.name}</Link></div>)
            : <p className="muted small">No AI agent uses this article yet. Publish it, then add it under an agent&apos;s Knowledge.</p>}
          <History rows={d.data.history} />
        </div>
      ) : null}
    </div>
  );
}
