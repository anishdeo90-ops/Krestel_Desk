"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, useApi, Icon, Loading, ErrorBox, Empty, plural, fmtDate, ago, type Any } from "@/components/kit";
import { useUI, useTitle } from "@/components/shell";

type Data = { agent: Any; knowledge: Any[]; workflows: Any[]; articles: Any[]; conversations: Any[] };
type P = { d: Data; reload: () => void };

const SECTIONS: Record<string, (p: P) => React.ReactNode> = {
  overview: (p) => <Overview {...p} />, knowledge: (p) => <Knowledge {...p} />, workflows: (p) => <Workflows {...p} />,
  instructions: (p) => <Instructions {...p} />, config: (p) => <Config {...p} />, test: (p) => <Test {...p} />, deploy: (p) => <Deploy {...p} />,
};

export default function AgentPage() {
  const { id, section } = useParams<{ id: string; section: string }>();
  const { version } = useUI();
  const r = useApi<Data>(`/api/ai/agents/${id}?v=${version}`);
  useTitle(<Link href="/ai" className="t" style={{ color: "var(--accent)" }}>AI agents</Link>);
  if (r.error) return <div className="card"><Empty icon="ai" title="Agent not found"><p>{r.error}</p><Link className="btn" href="/ai">Back</Link></Empty></div>;
  if (!r.data) return <Loading />;
  const g = r.data.agent;
  const item = (s: string, label: string, icon?: string, sub?: boolean) => (
    <Link href={`/ai/${id}/${s}`} className={`${sub ? "sub" : ""} ${section === s ? "on" : ""}`}>{icon ? <Icon name={icon} /> : null}{label}</Link>
  );
  return (
    <div className="ai">
      <nav className="ainav" aria-label="Agent sections">
        <div className="who"><div className="face">{g.config.avatar}</div><h3 style={{ marginTop: 10 }}>{g.name}</h3>
          <span className={`badge ${g.active ? "b-live" : "b-grey"}`}>● {g.active ? "Active" : "Inactive"}</span></div>
        {item("overview", "Overview", "eye")}
        <div className="grp"><Icon name="layers" />Build</div>
        {item("knowledge", "Knowledge", undefined, true)}{item("workflows", "Workflows", undefined, true)}
        {item("instructions", "Instructions", undefined, true)}{item("config", "Configuration", undefined, true)}
        {item("test", "Test", "flask")}{item("deploy", "Deploy", "rocket")}
        <Link href="/ai" style={{ marginTop: "auto" }} className="small muted"><Icon name="left" />All agents</Link>
      </nav>
      <div className="aibody">{(SECTIONS[section] ?? SECTIONS.overview)({ d: r.data, reload: r.reload })}</div>
    </div>
  );
}

const patchAgent = (id: string, body: Any) => api("PATCH", `/api/ai/agents/${id}`, body);

function Overview({ d }: P) {
  const { act } = useUI();
  const router = useRouter();
  const g = d.agent;
  const live = d.workflows.filter((w) => w.status === "live").length;
  const steps: [string, boolean, string][] = [
    ["Describe your business", !!g.context.trim(), "instructions"], ["Write instructions", !!g.instructions.trim(), "instructions"],
    ["Add knowledge", d.knowledge.some((k) => k.status === "ready"), "knowledge"], ["Publish a workflow", live > 0, "workflows"], ["Turn on a channel", !!g.channels.web, "deploy"],
  ];
  const done = steps.filter((s) => s[1]).length;
  return (
    <>
      <div className="row between wrap"><h1>Overview</h1>
        <label className="row"><input type="checkbox" checked={g.active} onChange={(e) => act(() => patchAgent(g.id, { active: e.target.checked }), e.target.checked ? "Agent is active" : "Agent is inactive")} /> Agent is active</label></div>
      <p className="lead">Name it, check what&apos;s set up, and finish the rest.</p>
      <label className="field" style={{ maxWidth: 420 }}>Agent name
        <input key={g.name} defaultValue={g.name} maxLength={80} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== g.name) act(() => patchAgent(g.id, { name: v }), "Renamed"); }} /></label>
      <div className="grid3" style={{ margin: "20px 0", maxWidth: 900 }}>
        <div className="card pad"><div className="muted small">Knowledge sources</div><div style={{ fontSize: 26, fontWeight: 700 }}>{d.knowledge.length}</div></div>
        <div className="card pad"><div className="muted small">Live workflows</div><div style={{ fontSize: 26, fontWeight: 700 }}>{live}<span className="muted" style={{ fontSize: 14, fontWeight: 400 }}> / {d.workflows.length}</span></div></div>
        <div className="card pad"><div className="muted small">Setup</div><div style={{ fontSize: 26, fontWeight: 700 }}>{done}/{steps.length}</div></div>
      </div>
      <div className="card pad" style={{ maxWidth: 900 }}>
        <h3 style={{ marginBottom: 8 }}>Setup checklist</h3>
        {steps.map(([l, ok, s]) => (
          <div className="check" key={l}><span className={`ok ${ok ? "y" : "n"}`}>{ok ? <Icon name="check" size={14} /> : null}</span><span className="grow">{l}</span>{ok ? null : <Link href={`/ai/${g.id}/${s}`}>Set up →</Link>}</div>
        ))}
        <button className="btn danger sm" style={{ marginTop: 16 }} onClick={async () => {
          if (!confirm(`Delete ${g.name}, its knowledge, workflows and chat history? This can't be undone.`)) return;
          if (await act(() => api("DELETE", `/api/ai/agents/${g.id}`), "Agent deleted")) router.push("/ai");
        }}><Icon name="trash" />Delete agent</button>
      </div>
    </>
  );
}

function Knowledge({ d }: P) {
  const { act, toast } = useUI();
  const [tab, setTab] = useState<"url" | "file" | "article" | "qa">("qa");
  const [busy, setBusy] = useState(false);
  const g = d.agent;
  const of = (k: string) => d.knowledge.filter((x) => x.kind === k);
  const add = (body: Any, ok: string) => act(() => api("POST", `/api/ai/agents/${g.id}/knowledge`, body), ok);
  const remove = (k: Any) => confirm(`Remove "${k.title}" from this agent?`) && act(() => api("DELETE", `/api/ai/knowledge/${k.id}`), "Removed");
  const rm = (k: Any) => <button className="icon-btn" aria-label={`Remove ${k.title}`} onClick={() => remove(k)}><Icon name="trash" /></button>;
  const view = async (k: Any) => { try { const x = await api("GET", `/api/ai/knowledge/${k.id}`); if (x.download) window.open(x.download, "_blank"); } catch (e) { toast((e as Error).message, true); } };
  const tabs = [["url", "Web pages", "link"], ["file", "Files", "file"], ["article", "KB articles", "kb"], ["qa", "Q&As", "qa"]] as const;
  const line = { padding: "8px 0", borderBottom: "1px solid var(--border)", maxWidth: 700 };

  let body: React.ReactNode = null;
  if (tab === "url") body = <>
    <p className="muted small">The page is fetched now and its text is stored, so the agent can answer from it. Re-add it to refresh.</p>
    <form className="row" style={{ maxWidth: 700 }} onSubmit={async (e) => {
      e.preventDefault(); const f = e.currentTarget; setBusy(true);
      if (await add({ kind: "url", url: (f.elements.namedItem("u") as HTMLInputElement).value }, "Page added")) f.reset();
      setBusy(false);
    }}><input name="u" type="url" required placeholder="https://help.example.com/returns" aria-label="Page address" /><button className="btn primary" disabled={busy}>{busy ? "Reading…" : "Add"}</button></form>
    {of("url").map((k) => <div className="row" style={line} key={k.id}><Icon name="link" /><span className="grow"><b>{k.title}</b><br /><a className="small" href={k.url} target="_blank" rel="noreferrer">{k.url}</a> <span className="small muted">· {k.chars.toLocaleString()} characters</span></span>{rm(k)}</div>)}
  </>;
  if (tab === "file") body = <>
    <p className="muted small">PDF, DOCX, TXT, MD or CSV up to 10 MB, stored securely. Text files are read now; PDF and DOCX are stored but not yet searchable by the agent.</p>
    <label className="btn" tabIndex={0}><Icon name="upload" />{busy ? "Uploading…" : "Choose files"}
      <input type="file" multiple accept=".pdf,.docx,.txt,.md,.csv" hidden onChange={async (e) => {
        const files = [...(e.target.files ?? [])]; e.target.value = ""; setBusy(true);
        for (const f of files) { const fd = new FormData(); fd.append("file", f); await add(fd, `${f.name} uploaded`); }
        setBusy(false);
      }} /></label>
    {of("file").map((k) => <div className="row" style={line} key={k.id}><Icon name="file" />
      <button className="linkish grow" style={{ textAlign: "left" }} onClick={() => view(k)}>{k.title}</button>
      <span className={`badge ${k.status === "ready" ? "b-live" : "b-grey"}`}>{k.status === "ready" ? "Searchable" : "Stored only"}</span>
      <span className="small muted">{Math.ceil((k.size_bytes ?? 0) / 1024)} KB</span>{rm(k)}</div>)}
  </>;
  if (tab === "article") body = d.articles.length ? <>
    <p className="muted small">Pick which published articles the agent may answer from. Edits to an article update the agent automatically.</p>
    {d.articles.map((a) => { const k = d.knowledge.find((x) => x.article_id === a.id);
      return <label className="check" style={line} key={a.id}><input type="checkbox" checked={!!k} onChange={(e) => e.target.checked ? add({ kind: "article", article_id: a.id }, "Article added") : act(() => api("DELETE", `/api/ai/knowledge/${k.id}`), "Article removed")} />
        <span className="grow">{a.title}</span><span className="small muted">{a.folder}</span></label>; })}
  </> : <Empty icon="kb" title="No published articles yet"><p>Publish articles in the knowledge base, then pick them here.</p><Link className="btn" href="/kb">Open knowledge base</Link></Empty>;
  if (tab === "qa") body = <>
    <form className="card pad stack" style={{ maxWidth: 700 }} onSubmit={async (e) => {
      e.preventDefault(); const f = e.currentTarget; const v = Object.fromEntries(new FormData(f));
      if (await add({ kind: "qa", question: v.q, answer: v.a }, "Q&A added")) f.reset();
    }}>
      <label className="field">Question<input name="q" required maxLength={300} placeholder="Do you ship internationally?" /></label>
      <label className="field">Answer<textarea name="a" rows={3} required maxLength={5000} /></label>
      <div><button className="btn primary">Add Q&amp;A</button></div>
    </form>
    {of("qa").map((k) => <div className="card pad" style={{ maxWidth: 700, marginTop: 10 }} key={k.id}><div className="row between"><b>{k.title}</b>{rm(k)}</div><p className="muted" style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{k.content}</p></div>)}
  </>;
  return (
    <>
      <h1>Knowledge</h1><p className="lead">What your agent can draw on when it answers.</p>
      <div className="pills" role="tablist">{tabs.map(([t, l, ic]) => <button key={t} className={`pill ${tab === t ? "on" : ""}`} role="tab" onClick={() => setTab(t)}><Icon name={ic} />{l}{of(t).length ? ` (${of(t).length})` : ""}</button>)}</div>
      <div className="stack">{body}</div>
    </>
  );
}

function Workflows({ d }: P) {
  const { act, drawer, closeAll } = useUI();
  const router = useRouter();
  const [q, setQ] = useState("");
  const tpl = useApi<{ rows: Any[] }>("/api/ai/workflow-templates");
  const g = d.agent;
  const create = async (template_id?: string) => {
    const w = await act(() => api("POST", `/api/ai/agents/${g.id}/workflows`, { template_id }), "Workflow added");
    if (w) { closeAll(); router.push(`/ai/${g.id}/workflows/${w.id}`); }
  };
  const library = () => drawer(<>
    <h2 style={{ marginBottom: 20 }}>Add workflow</h2>
    <button className="opt" onClick={() => create()}><span className="ic"><Icon name="plus" /></span><span className="grow"><b>Start from scratch</b><br /><span className="small muted">Write the trigger and add each step yourself.</span></span><Icon name="right" /></button>
    <h3 style={{ margin: "28px 0 12px" }}>Or start from a template</h3>
    {(tpl.data?.rows ?? []).map((t) => { const has = d.workflows.some((w) => w.template_id === t.id);
      return <div className="card pad" style={{ marginBottom: 10 }} key={t.id}>
        <div className="row between"><b>{t.name}</b>{has ? <span className="badge b-live"><Icon name="check" size={13} />Added</span> : <button className="btn sm" onClick={() => create(t.id)}>Use</button>}</div>
        <div className="small muted" style={{ marginTop: 4 }}>{t.description} · {plural(t.steps.length, "step")}</div></div>; })}
  </>);
  const rows = d.workflows.filter((w) => !q.trim() || `${w.name} ${w.description}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <h1>Workflows</h1><p className="lead">Step-by-step playbooks the agent follows when a conversation matches a trigger.</p>
      <div className="row between wrap" style={{ marginBottom: 16, maxWidth: 1100 }}>
        <div className="searchbox" style={{ width: "min(380px,100%)" }}><Icon name="search" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search workflows" aria-label="Search workflows" /></div>
        <button className="btn primary" onClick={library}><Icon name="plus" />Add workflow</button>
      </div>
      <div className="card tablewrap" style={{ maxWidth: 1100 }}><table>
        <thead><tr><th>Workflow</th><th>Steps</th><th>Status</th><th>Created</th><th /></tr></thead>
        <tbody>{rows.length ? rows.map((w) => (
          <tr key={w.id}>
            <td><Link href={`/ai/${g.id}/workflows/${w.id}`} style={{ color: "var(--text)", fontWeight: 600 }}>{w.name}</Link><div className="small muted">{w.description}</div></td>
            <td>{w.steps.length}</td>
            <td><span className={`badge ${w.status === "live" ? "b-live" : "b-grey"}`}>{w.status === "live" ? "Live" : "Draft"}</span></td>
            <td className="muted">{new Date(w.created_at).toLocaleDateString()}</td>
            <td><button className="icon-btn" aria-label="Delete workflow" onClick={() => confirm(`Delete "${w.name}"?`) && act(() => api("DELETE", `/api/ai/workflows/${w.id}`), "Workflow deleted")}><Icon name="trash" /></button></td>
          </tr>
        )) : <tr><td colSpan={5}><div className="empty"><div className="big"><Icon name="layers" /></div><h2>No workflows yet</h2><p>Start from a template or build one from scratch.</p></div></td></tr>}</tbody>
      </table></div>
    </>
  );
}

function Instructions({ d }: P) {
  const g = d.agent;
  return (
    <>
      <h1>Instructions</h1><p className="lead" style={{ marginBottom: 0 }}>Tell the agent who you are and how it should behave.</p>
      <CharBox id={g.id} field="context" value={g.context} title="Your business" hint="What you sell, who your customers are, and what they usually ask about."
        ph="e.g. We run an online plant shop. Most questions are about delivery times, plant care and returns." />
      <CharBox id={g.id} field="instructions" value={g.instructions} title="Rules and tone" hint="Guidance it follows in every conversation."
        ph="e.g. Keep answers under four sentences. Never promise a refund — say the team will review it." />
      <p className="small muted" style={{ marginTop: 16 }}>Answers come from your knowledge and workflows by keyword matching; these texts are stored with the agent for when a language model is connected.</p>
    </>
  );
}
function CharBox({ id, field, value, title, hint, ph }: { id: string; field: string; value: string; title: string; hint: string; ph: string }) {
  const { act } = useUI();
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const dirty = v !== value;
  return (
    <>
      <h2 style={{ marginTop: 28 }}>{title}</h2><p className="small muted" style={{ margin: "4px 0 10px" }}>{hint}</p>
      <div className="charbox"><textarea maxLength={500} placeholder={ph} value={v} onChange={(e) => setV(e.target.value)} aria-label={title} />
        <div className="foot">
          <button className="btn primary sm" disabled={!dirty} onClick={() => act(() => patchAgent(id, { [field]: v }), "Saved")}>Save</button>
          <button className="btn sm ghost" disabled={!dirty} onClick={() => setV(value)}>Discard</button>
          <span className="grow" /><span className="small muted">{v.length}/500</span>
        </div></div>
    </>
  );
}

const LANGS = ["English", "Hindi", "Spanish", "French", "German", "Arabic", "Portuguese"];
function Config({ d }: P) {
  const { act, drawer, closeAll } = useUI();
  const g = d.agent, c = g.config;
  const save = async (e: React.FormEvent<HTMLFormElement>, k: string) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body = k === "lang" ? { languages: fd.getAll("languages") } : Object.fromEntries(fd);
    if (await act(() => patchAgent(g.id, { config: body }), "Saved")) closeAll();
  };
  const forms: Record<string, [string, React.ReactNode]> = {
    lang: ["Languages", <><p className="muted small">Languages the agent should reply in.</p>{LANGS.map((l) => <label className="check" key={l}><input type="checkbox" name="languages" value={l} defaultChecked={c.languages.includes(l)} /> {l}</label>)}</>],
    tone: ["Conversation style", <>
      <label className="field">Tone<select name="tone" defaultValue={c.tone}>{["Friendly", "Professional", "Casual", "Formal"].map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="field">Answer length<select name="length" defaultValue={c.length}>{["Short", "Medium", "Detailed"].map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="field">When it doesn&apos;t know<textarea name="fallback" rows={3} required maxLength={500} defaultValue={c.fallback} /></label></>],
    handoff: ["Handover to your team", <>
      <label className="field">Hand over after this many unanswered questions<input name="handoffAfter" type="number" min={1} max={10} required defaultValue={c.handoffAfter} /></label>
      <label className="field">Message shown on handover<textarea name="handoffMsg" rows={3} required maxLength={500} defaultValue={c.handoffMsg} /></label>
      <p className="small muted">A handover creates a ticket in your queue with the chat transcript.</p></>],
    identity: ["Name and avatar", <>
      <label className="field">Name customers see<input name="displayName" required maxLength={40} defaultValue={c.displayName} /></label>
      <label className="field">Avatar (an emoji)<input name="avatar" required maxLength={8} defaultValue={c.avatar} /></label></>],
  };
  const open = (k: string) => drawer(<><h2 style={{ marginBottom: 20 }}>{forms[k][0]}</h2>
    <form className="stack" onSubmit={(e) => save(e, k)}>{forms[k][1]}<div className="actions"><button type="button" className="btn" onClick={closeAll}>Cancel</button><button className="btn primary">Save</button></div></form></>);
  const card = (k: string, ic: string, t: string, desc: string) => (
    <button className="opt" key={k} onClick={() => open(k)}><span className="ic"><Icon name={ic} /></span><span className="grow"><b style={{ fontSize: 15 }}>{t}</b><br /><span className="small muted">{desc}</span></span><Icon name="arrow" /></button>
  );
  return (
    <>
      <h1>Configuration</h1><p className="lead">How the agent talks, when it gives up, and who customers think they&apos;re talking to.</p>
      {card("lang", "globe", "Languages", c.languages.join(", "))}
      {card("tone", "tone", "Conversation style", `${c.tone} tone · ${c.length.toLowerCase()} answers`)}
      {card("handoff", "handoff", "Handover to your team", `After ${plural(Number(c.handoffAfter), "unanswered question")}`)}
      {card("identity", "id", "Name and avatar", `${c.avatar} ${c.displayName}`)}
    </>
  );
}

function Test({ d }: P) {
  const { toast, changed } = useUI();
  const g = d.agent;
  const key = `kestrel-test-${g.id}`;
  const [conv, setConv] = useState<{ id: string; messages: Any[]; handed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const start = async () => {
    try {
      const r = await api("POST", `/api/ai/agents/${g.id}/conversations`);
      sessionStorage.setItem(key, r.id);
      setConv({ id: r.id, messages: r.messages, handed: false });
    } catch (e) { toast((e as Error).message, true); }
  };
  useEffect(() => {
    const saved = sessionStorage.getItem(key);
    if (saved) api("GET", `/api/ai/conversations/${saved}`).then((r) => setConv({ id: saved, messages: r.messages, handed: r.conversation.handed_over })).catch(start);
    else start();
  }, [g.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [conv?.messages.length]);
  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = e.currentTarget, input = f.elements.namedItem("m") as HTMLInputElement, text = input.value.trim();
    if (!text || !conv) return;
    input.value = "";
    setBusy(true);
    try {
      const r = await api("POST", `/api/ai/conversations/${conv.id}`, { text });
      setConv({ id: conv.id, messages: r.messages, handed: r.conversation.handed_over });
      if (r.conversation.ticket_id && !conv.handed) changed();
    } catch (err) { toast((err as Error).message, true); }
    setBusy(false);
    input.focus();
  };
  return (
    <>
      <div className="row between wrap"><h1>Test</h1><button className="btn sm" onClick={start}>Restart chat</button></div>
      <p className="lead">Chat with your agent before customers do. It answers from live workflows, Q&amp;As, web pages, files and the KB articles you picked. Every chat is saved; a handover creates a real ticket under your own email.</p>
      <div className="chat">
        <div className="chatlog" ref={log} aria-live="polite">
          {!conv ? <div className="bub sys">Starting…</div> : conv.messages.map((m) => (
            <div key={m.id} className={`bub ${m.role === "user" ? "me" : m.role === "bot" ? "bot" : "sys"}`}>
              {m.source?.kind === "ticket" ? <Link href={`/tickets/${m.source.id}`}>{m.body}</Link> : m.body}
              {m.role === "bot" && m.source?.title && m.source.kind !== "workflow" ? <div className="small muted" style={{ marginTop: 6 }}>Source: {m.source.title}</div> : null}
            </div>
          ))}
          {busy ? <div className="bub sys">…</div> : null}
        </div>
        <form className="chatin" onSubmit={send}>
          <input name="m" autoComplete="off" placeholder={conv?.handed ? "Handed over — your messages go to the ticket" : "Type a customer message…"} aria-label="Message" disabled={!conv || busy} />
          <button className="btn primary" disabled={!conv || busy}>Send</button>
        </form>
      </div>
      {d.conversations.length ? <>
        <h3 style={{ margin: "24px 0 8px" }}>Recent conversations</h3>
        <div className="card tablewrap" style={{ maxWidth: 720 }}><table>
          <thead><tr><th>Started</th><th>Where</th><th>Who</th><th>Messages</th><th>Ticket</th></tr></thead>
          <tbody>{d.conversations.map((c) => (
            <tr key={c.id}><td title={fmtDate(c.created_at)}>{ago(c.created_at)}</td><td>{c.channel === "web" ? "Website" : "Test"}</td>
              <td>{c.visitor_name || c.visitor_email || "You"}</td><td>{c.ai_messages?.[0]?.count ?? 0}</td>
              <td>{c.ticket_id ? <Link href={`/tickets/${c.ticket_id}`}>Open</Link> : c.handed_over ? "Handed over" : "—"}</td></tr>
          ))}</tbody>
        </table></div>
      </> : null}
    </>
  );
}

function Deploy({ d }: P) {
  const { act, drawer, closeAll } = useUI();
  const g = d.agent;
  const url = typeof window === "undefined" ? "" : `${window.location.origin}/chat/${g.id}`;
  const web = () => drawer(<>
    <h2>Website chat widget</h2>
    <label className="check" style={{ margin: "16px 0" }}><input type="checkbox" defaultChecked={!!g.channels.web} onChange={(e) => act(() => patchAgent(g.id, { channels: { web: e.target.checked } }), e.target.checked ? "Website chat is on" : "Website chat is off")} /> Widget is on</label>
    {!g.active ? <p className="errbox small">The agent is inactive, so the chat page won&apos;t open until you turn it on in Overview.</p> : null}
    <p className="muted small">The chat page: <a href={url} target="_blank" rel="noreferrer">{url}</a></p>
    <p className="muted small">To put it on your website, paste this before the closing &lt;/body&gt; tag. It only works for visitors once this app runs on a public address (right now it runs on this laptop).</p>
    <pre className="code">{`<iframe src="${url}"\n  style="position:fixed;bottom:16px;right:16px;width:360px;height:520px;border:0;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.2)"\n  title="Chat with us"></iframe>`}</pre>
    <button className="btn" onClick={closeAll}>Done</button>
  </>);
  const other = (t: string) => drawer(<><h2>{t}</h2>
    <p className="muted" style={{ marginTop: 12 }}>Connecting {t} needs a business account with that platform and its API credentials. Once you have them, this channel can be wired to the same agent and ticket flow.</p>
    <button className="btn" onClick={closeAll}>Got it</button></>);
  const ch = [["web", "chat", "Website chat widget", "A chat page and embed code for your site."], ["whatsapp", "phone", "WhatsApp", "Answer messages on your business number."],
    ["instagram", "camera", "Instagram", "Reply to direct messages."], ["facebook", "people", "Facebook Messenger", "Reply to page messages."]];
  return (
    <>
      <h1>Deploy</h1><p className="lead">Where customers can reach this agent.</p>
      {ch.map(([k, ic, t, desc]) => (
        <button key={k} className="opt" onClick={() => k === "web" ? web() : other(t)}><span className="ic"><Icon name={ic} /></span>
          <span className="grow"><b style={{ fontSize: 15 }}>{t}</b><br /><span className="small muted">{desc}</span></span>
          {k === "web" ? <span className={`badge ${g.channels.web ? "b-live" : "b-grey"}`}>{g.channels.web ? "On" : "Off"}</span> : <span className="badge b-grey">Needs account</span>}<Icon name="arrow" /></button>
      ))}
    </>
  );
}
