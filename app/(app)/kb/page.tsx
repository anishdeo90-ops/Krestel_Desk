"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, useApi, Icon, Loading, ErrorBox, ago, plural, qs, type Any } from "@/components/kit";
import { useUI, useTitle } from "@/components/shell";

export default function KB() {
  const { version, act, drawer, closeAll } = useUI();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(text), 300); return () => clearTimeout(t); }, [text]);
  const all = useApi<{ rows: Any[] }>(`/api/articles?v=${version}`);
  const found = useApi<{ rows: Any[] }>(q ? `/api/articles${qs({ q, v: version })}` : null);
  const tpl = useApi<{ rows: Any[] }>(`/api/articles/templates?v=${version}`);
  useTitle(<span className="t">Knowledge base</span>);

  if (all.error) return <ErrorBox error={all.error} retry={all.reload} />;
  if (!all.data || !tpl.data) return <Loading />;
  const rows = q ? found.data?.rows ?? [] : all.data.rows;
  const unused = tpl.data.rows.filter((t) => !t.added);
  const addTemplates = (ids?: string[]) => act(() => api("POST", "/api/articles/templates", { ids }).then((r) => r), undefined)
    .then((r) => { if (r) { closeAll(); act(async () => r, `${plural(r.created, "draft article")} added`); } });
  const head = (
    <div className="kbhead"><div className="row between wrap">
      <div><h1>Knowledge base</h1><p className="muted" style={{ margin: "6px 0 0" }}>Self-help articles your customers can read before they write in — and your team can paste into replies.</p></div>
      {all.data.rows.length ? <Link className="btn primary" href="/kb/new"><Icon name="plus" />New article</Link> : null}
    </div></div>
  );
  const preview = (t: Any) => drawer(<>
    <div className="small muted">{t.folder}</div><h2 style={{ margin: "4px 0 16px" }}>{t.title}</h2>
    <p style={{ whiteSpace: "pre-wrap" }}>{t.body}</p>
    {t.added ? <p className="muted">Already added.</p> : <button className="btn primary" onClick={() => addTemplates([t.id])}>Add as draft</button>}
  </>);

  if (!all.data.rows.length) return (
    <div className="card">{head}
      <div className="split">
        <div style={{ textAlign: "center" }}>
          <div className="empty" style={{ padding: 0 }}><div className="big"><Icon name="kb" /></div></div>
          <h2>Write your first article</h2><p className="muted">Answer a question once, then point every customer who asks it here.</p>
          <Link className="btn primary" href="/kb/new">Create article</Link>
        </div>
        <div className="or">or</div>
        <div>
          <h2 style={{ textAlign: "center" }}>Start from a draft</h2>
          <p className="muted" style={{ textAlign: "center" }}>Common topics most support teams need. Edit them to fit.</p>
          <div className="sugg">{tpl.data.rows.map((t) => <div key={t.id}><Icon name="file" /><span className="grow">{t.title}</span><button className="btn sm ghost" onClick={() => preview(t)}>Preview</button></div>)}</div>
          {unused.length ? <div style={{ textAlign: "center", marginTop: 16 }}><button className="btn" onClick={() => addTemplates()}>Add all as drafts</button></div> : null}
        </div>
      </div>
    </div>
  );
  return (
    <div className="card">{head}
      <div className="toolbar">
        <div className="searchbox" style={{ width: "min(340px,100%)" }}><Icon name="search" />
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search articles" aria-label="Search articles" /></div>
        {unused.length ? <div className="pager"><span className="small muted">{plural(unused.length, "starter draft")} available</span>
          <button className="btn sm" onClick={() => drawer(<><h2 style={{ marginBottom: 16 }}>Starter drafts</h2>
            <div className="sugg">{unused.map((t) => <div key={t.id}><Icon name="file" /><span className="grow">{t.title}</span><button className="btn sm ghost" onClick={() => preview(t)}>Preview</button></div>)}</div>
            <button className="btn" style={{ marginTop: 16 }} onClick={() => addTemplates(unused.map((t) => t.id))}>Add all as drafts</button></>)}>Browse</button></div> : null}
      </div>
      <div className="tablewrap"><table>
        <thead><tr><th>Title</th><th>Folder</th><th>Status</th><th>Updated</th></tr></thead>
        <tbody>
          {rows.length ? rows.map((a) => (
            <tr key={a.id}>
              <td className="name"><Link href={`/kb/${a.id}`} style={{ color: "var(--text)" }}>{a.title}</Link></td>
              <td>{a.folder || <span className="faint">—</span>}</td>
              <td><span className={`badge ${a.status === "published" ? "b-live" : "b-grey"}`}>{a.status === "published" ? "Published" : "Draft"}</span></td>
              <td className="muted">{ago(a.updated_at)}</td>
            </tr>
          )) : <tr><td colSpan={4}><div className="empty"><h2>No articles match</h2></div></td></tr>}
        </tbody>
      </table></div>
    </div>
  );
}
