"use client";

import Link from "next/link";
import { useState } from "react";
import { api, useApi, Icon, Avatar, Loading, ago, cap, type Any } from "@/components/kit";
import { useUI, useTitle } from "@/components/shell";

export default function Settings() {
  const { lookups: l, act, modal, closeAll, reloadLookups, version } = useUI();
  const inbox = useApi<Any>(`/api/sync?v=${version}`);
  const orgs = useApi<{ rows: Any[] }>(`/api/organizations?v=${version}`);
  const pub = useApi<{ url: string | null }>(`/api/public-url?v=${version}`);
  const shop = useApi<Any>(`/api/shopify?v=${version}`);
  const [syncing, setSyncing] = useState(false);
  useTitle(<span className="t">Settings</span>);
  if (!l) return <Loading />;
  const admin = l.me.role === "admin";
  // Lookup changes affect every screen, so reload them after each save.
  const run = async (fn: () => Promise<unknown>, ok: string) => { const r = await act(fn, ok); if (r) reloadLookups(); return r; };

  const addAgent = () => modal(<>
    <h2>Add a team member</h2>
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      if (await run(() => api("POST", "/api/agents", Object.fromEntries(new FormData(e.currentTarget))), "Team member added")) closeAll();
    }}>
      <label className="field">Full name<input name="full_name" required maxLength={120} /></label>
      <label className="field">Email<input name="email" type="email" required /></label>
      <label className="field">Temporary password<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
      <label className="field">Role<select name="role" defaultValue="agent"><option value="agent">Agent</option><option value="admin">Admin</option></select></label>
      <p className="small muted">Share the password with them privately; they can sign in right away.</p>
      <div className="actions"><button type="button" className="btn" onClick={closeAll}>Cancel</button><button className="btn primary">Add</button></div>
    </form>
  </>);

  const addOrg = () => modal(<>
    <h2>New organization</h2>
    <form className="stack" onSubmit={async (e) => {
      e.preventDefault();
      if (await act(() => api("POST", "/api/organizations", Object.fromEntries(new FormData(e.currentTarget))), "Organization created — its admin can sign in now")) closeAll();
    }}>
      <p className="small muted" style={{ margin: 0 }}>A separate workspace with its own tickets, contacts, articles and AI agents. Nobody here sees its data, and it doesn&apos;t see yours. It starts with a copy of your SLA targets, groups and ticket types.</p>
      <label className="field">Organization name<input name="name" required maxLength={120} /></label>
      <label className="field">Admin&apos;s full name<input name="admin_name" required maxLength={120} /></label>
      <label className="field">Admin&apos;s email (their login)<input name="admin_email" type="email" required /></label>
      <label className="field">Password<input name="admin_password" type="password" required minLength={8} autoComplete="new-password" /></label>
      <div className="actions"><button type="button" className="btn" onClick={closeAll}>Cancel</button><button className="btn primary">Create</button></div>
    </form>
  </>);

  const lookupCard = (title: string, path: string, rows: { id: string; name: string }[], hint: string) => (
    <div className="card pad">
      <h3>{title}</h3><p className="small muted" style={{ margin: "4px 0 10px" }}>{hint}</p>
      {rows.map((r) => (
        <div className="row" key={r.id} style={{ padding: "4px 0" }}>
          <input key={r.name} defaultValue={r.name} disabled={!admin} maxLength={80} aria-label={`${title} name`}
            onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== r.name) run(() => api("PATCH", `/api/${path}/${r.id}`, { name: v }), "Renamed"); }} />
          {admin ? <button className="icon-btn" aria-label={`Delete ${r.name}`} onClick={() => confirm(`Delete "${r.name}"? Tickets using it will show none.`) && run(() => api("DELETE", `/api/${path}/${r.id}`), "Deleted")}><Icon name="trash" /></button> : null}
        </div>
      ))}
      {admin ? <form className="row" style={{ marginTop: 8 }} onSubmit={async (e) => {
        e.preventDefault(); const f = e.currentTarget;
        if (await run(() => api("POST", `/api/${path}`, { name: (f.elements.namedItem("name") as HTMLInputElement).value }), "Added")) f.reset();
      }}><input name="name" required maxLength={80} placeholder="New name" aria-label={`New ${title}`} /><button className="btn">Add</button></form> : null}
    </div>
  );

  const hrs = (m: number) => +(m / 60).toFixed(2);
  return (
    <div className="stack" style={{ maxWidth: 1000 }}>
      <div className="card pad">
        <h3>Public address</h3>
        {pub.data?.url ? <>
          <p className="small muted" style={{ margin: "4px 0 10px" }}>Kestrel is reachable on the internet here (through ngrok, while this laptop is on). Use it for Shopify:</p>
          <div className="small">App URL: <code>{pub.data.url}</code></div>
          <div className="small">Allowed redirection URL: <code>{pub.data.url}/api/shopify/callback</code></div>
        </> : <p className="small muted" style={{ margin: "4px 0 0" }}>Not online. Run <b>set-ngrok-token.cmd</b> in the Kestrel Desk folder once, then reopen Kestrel from the desktop icon.</p>}
      </div>
      <div className="card pad">
        <div className="row between"><div><h3>Organizations</h3><p className="small muted" style={{ margin: "4px 0 0" }}>You&apos;re signed in to <b>{l.org.name}</b>. Each organization has its own logins and sees only its own data.</p></div>
          {admin ? <button className="btn sm primary" onClick={addOrg}><Icon name="plus" />New organization</button> : null}</div>
        {orgs.data?.rows.length ? <div className="tablewrap" style={{ marginTop: 10 }}><table>
          <thead><tr><th>Name</th><th>Logins</th><th>Created</th></tr></thead>
          <tbody>{orgs.data.rows.map((o) => <tr key={o.id}><td className="name">{o.name}{o.mine ? <span className="badge b-live" style={{ marginLeft: 8 }}>You are here</span> : null}</td><td>{o.people}</td><td className="muted">{ago(o.created_at)}</td></tr>)}</tbody>
        </table></div> : null}
      </div>
      <div className="card pad">
        <div className="row between wrap"><div><h3>Email inbox</h3>
          <p className="small muted" style={{ margin: "4px 0 0" }}>{inbox.data?.noInbox ? "Emails sent to your support address become tickets here once an inbox is connected." : <>New emails become tickets and replies go out from {inbox.data?.inbox ?? "the connected Gmail account"}.</>} Checked every 2 minutes.</p></div>
          {inbox.data?.noInbox ? null : <button className="btn" disabled={syncing} onClick={async () => { setSyncing(true); const r = await act(() => api("POST", "/api/sync")); setSyncing(false); if (r) { inbox.reload(); act(async () => r, `Checked ${r.scanned} emails: ${r.created} new ticket(s), ${r.appended} reply(ies)`); } }}>
            <Icon name="refresh" />{syncing ? "Checking…" : "Check now"}</button>}</div>
        {inbox.data?.noInbox ? <p className="small muted" style={{ marginTop: 8 }}>No inbox is connected to this organization yet, so no emails come in here.</p>
          : <p className="small" style={{ marginTop: 8 }}>Last checked: {inbox.data?.lastSyncedAt ? ago(inbox.data.lastSyncedAt) : "never"}</p>}
        {inbox.data?.ownConnection && admin ? <button className="btn sm" style={{ marginTop: 8 }} onClick={() => confirm("Disconnect this inbox? New emails stop coming in and replies can't be sent until it is connected again. Tickets stay.") && run(() => api("DELETE", "/api/inbox"), "Inbox disconnected").then(() => inbox.reload())}>Disconnect</button> : null}
        {inbox.data?.noInbox && admin ? <form className="stack" style={{ marginTop: 10, gap: 8, maxWidth: 520 }} onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; if (await run(() => api("POST", "/api/inbox", Object.fromEntries(new FormData(f))), "Inbox connected: new emails become tickets from now on")) { f.reset(); inbox.reload(); } }}>
            <b className="small">Connect a Gmail inbox through your Composio account</b>
            <label className="field">Gmail address<input name="email" type="email" placeholder="support@yourcompany.com" required autoComplete="off" /></label>
            <label className="field">Composio API key<input name="api_key" type="password" placeholder="ck_…" required autoComplete="off" /></label>
            <p className="small muted" style={{ margin: 0 }}>Connect the Gmail in Composio first; its API key is under Settings → API Keys. Kestrel finds that Gmail connection with the key and checks it before saving, keeps the key on the server and never shows it again. Only new emails, from now on, become tickets.</p>
            <div><button className="btn primary">Connect inbox</button></div>
          </form> : null}
      </div>

      <div className="card pad">
        <div className="row between wrap"><div><h3>Shopify</h3>
          <p className="small muted" style={{ margin: "4px 0 0" }}>Shows each customer&apos;s orders (items, payment, delivery, returns, refunds) beside their tickets, live from your store.</p></div>
          {shop.data?.connected && admin ? <button className="btn sm" onClick={() => run(() => api("DELETE", "/api/shopify"), "Shopify disconnected")}>Disconnect</button> : null}</div>
        {shop.data?.connected ? <p className="small" style={{ marginTop: 8 }}>Connected to <b>{shop.data.shop}</b> (app {shop.data.client_id}).</p>
          : admin ? <form className="stack" style={{ marginTop: 10, gap: 8, maxWidth: 520 }} onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; if (await run(() => api("POST", "/api/shopify", Object.fromEntries(new FormData(f))), "Shopify connected")) f.reset(); }}>
            <label className="field">Store domain<input name="shop" placeholder="your-store.myshopify.com" required /></label>
            <label className="field">Client ID<input name="client_id" required autoComplete="off" /></label>
            <label className="field">Client secret<input name="client_secret" type="password" required autoComplete="off" /></label>
            <p className="small muted" style={{ margin: 0 }}>From your app in the Shopify Dev Dashboard (Settings → Credentials). The app must be installed on this store with read_orders, read_customers, read_fulfillments and read_returns. The secret is stored on the server and never shown again.</p>
            <div><button className="btn primary">Connect Shopify</button></div>
          </form> : <p className="small muted" style={{ marginTop: 8 }}>Not connected. An admin can connect it here.</p>}
      </div>

      <div className="card pad">
        <div className="row between"><h3>Team</h3>{admin ? <button className="btn sm primary" onClick={addAgent}><Icon name="plus" />Add member</button> : null}</div>
        <div className="tablewrap" style={{ marginTop: 10 }}><table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th /></tr></thead>
          <tbody>{l.agents.map((a) => { const self = a.id === l.me.id;
            return (
              <tr key={a.id}>
                <td className="name"><span className="row"><Avatar name={a.full_name || a.email} small />
                  {admin || self ? <input key={a.full_name} defaultValue={a.full_name ?? ""} maxLength={120} aria-label="Name" style={{ maxWidth: 200 }}
                    onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== a.full_name) run(() => api("PATCH", `/api/agents/${a.id}`, { full_name: v }), "Name saved"); }} /> : a.full_name}</span></td>
                <td>{a.email}</td>
                <td>{admin && !self ? <select value={a.role} style={{ width: "auto" }} onChange={(e) => run(() => api("PATCH", `/api/agents/${a.id}`, { role: e.target.value }), "Role changed")}>
                  <option value="agent">Agent</option><option value="admin">Admin</option></select> : cap(a.role)}</td>
                <td><span className={`badge ${a.is_active ? "b-live" : "b-grey"}`}>{a.is_active ? "Active" : "Disabled"}</span></td>
                <td>{admin && !self ? <button className="btn sm ghost" onClick={() => run(() => api("PATCH", `/api/agents/${a.id}`, { is_active: !a.is_active }), a.is_active ? "Disabled — they can't sign in" : "Enabled")}>{a.is_active ? "Disable" : "Enable"}</button> : null}
                  <Link className="small" style={{ marginLeft: 8 }} href={`/tickets?view=unresolved&agent=${a.id}`}>Tickets</Link></td>
              </tr>
            ); })}</tbody>
        </table></div>
      </div>

      <CannedCard />

      <FieldsCard />

      <BlockCard />

      <div className="card pad">
        <h3>SLA policies</h3><p className="small muted" style={{ margin: "4px 0 10px" }}>How fast each priority must get a first reply and be resolved, in hours. New tickets and priority changes use these.</p>
        <div className="tablewrap"><table>
          <thead><tr><th>Priority</th><th>First response (hours)</th><th>Resolution (hours)</th></tr></thead>
          <tbody>{l.sla.map((s) => (
            <tr key={s.priority}>
              <td><span className="row"><span className="pdot" style={{ background: `var(--p-${s.priority})` }} />{cap(s.priority)}</span></td>
              {(["first_response_minutes", "resolution_minutes"] as const).map((k) => (
                <td key={k}><input key={s[k]} type="number" min={0.25} step={0.25} defaultValue={hrs(s[k])} disabled={!admin} style={{ maxWidth: 120 }} aria-label={`${s.priority} ${k}`}
                  onBlur={(e) => { const m = Math.round(Number(e.target.value) * 60); if (m && m !== s[k]) run(() => api("PATCH", `/api/sla/${s.priority}`, { ...s, [k]: m }), "SLA saved"); }} /></td>
              ))}
            </tr>
          ))}</tbody>
        </table></div>
      </div>

      <div className="grid2">
        {lookupCard("Groups", "groups", l.groups, "Teams tickets can be routed to.")}
        {lookupCard("Ticket types", "ticket-types", l.types, "What kind of request a ticket is.")}
      </div>
      {!admin ? <p className="small muted">Only admins can change team, SLA, groups and types.</p> : null}
    </div>
  );
}

/** Canned responses (preset replies) the whole team can insert into a reply. */
function CannedCard() {
  const { act, version } = useUI();
  const d = useApi<{ rows: { id: string; title: string; body: string; is_default: boolean }[] }>(`/api/canned?v=${version}`);
  const save = (fn: () => Promise<unknown>, ok: string) => act(fn, ok).then((r) => { if (r) d.reload(); return r; });
  return (
    <div className="card pad">
      <h3>Canned responses</h3>
      <p className="small muted" style={{ margin: "4px 0 10px" }}>Preset replies agents insert from the reply box. The default one is filled in when Reply opens.
        Placeholders: {"{{contact.first_name}}"}, {"{{contact.name}}"}, {"{{contact.email}}"}, {"{{ticket.id}}"}, {"{{ticket.subject}}"}, {"{{agent.name}}"}.</p>
      {!d.data ? <Loading rows={2} /> : <div className="stack" style={{ gap: 12 }}>
        {d.data.rows.map((r) => (
          <form key={r.id + r.title + r.body} className="stack" style={{ gap: 6, border: "1px solid var(--border)", borderRadius: 8, padding: 10 }}
            onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); save(() => api("PATCH", `/api/canned/${r.id}`, { title: f.title, body: f.body }), "Canned response saved"); }}>
            <input name="title" defaultValue={r.title} maxLength={120} required aria-label="Title" />
            <textarea name="body" defaultValue={r.body} rows={5} required aria-label="Message" />
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn sm primary">Save</button>
              {r.is_default ? <span className="badge b-live">Default for Reply</span>
                : <button type="button" className="btn sm ghost" onClick={() => save(() => api("PATCH", `/api/canned/${r.id}`, { is_default: true }), "Now filled in when Reply opens")}>Make default</button>}
              <button type="button" className="btn sm ghost" onClick={() => confirm(`Delete "${r.title}"?`) && save(() => api("DELETE", `/api/canned/${r.id}`), "Deleted")}><Icon name="trash" />Delete</button>
            </div>
          </form>
        ))}
        <form className="stack" style={{ gap: 6 }} onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; if (await save(() => api("POST", "/api/canned", Object.fromEntries(new FormData(f))), "Canned response added")) f.reset(); }}>
          <b className="small">Add a canned response</b>
          <input name="title" placeholder="Title, e.g. Ask for order number" maxLength={120} required aria-label="New title" />
          <textarea name="body" rows={4} placeholder={"Hi {{contact.first_name}},\n\nCould you share your order number (it starts with TR)?\n\nRegards,\nTeam TRUEREVO"} required aria-label="New message" />
          <div><button className="btn sm primary"><Icon name="plus" />Add</button></div>
        </form>
      </div>}
    </div>
  );
}

/** Custom ticket fields: each organization adds its own (shown on tickets and in the filters). */
function FieldsCard() {
  const { lookups: l, act, reloadLookups } = useUI();
  const admin = l?.me.role === "admin";
  const [kind, setKind] = useState("text");
  const save = (fn: () => Promise<unknown>, ok: string) => act(fn, ok).then((r) => { if (r) reloadLookups(); return r; });
  const KINDS: Record<string, string> = { text: "Text", dropdown: "Dropdown", number: "Number", date: "Date", checkbox: "Yes / no" };
  return (
    <div className="card pad">
      <h3>Ticket fields</h3>
      <p className="small muted" style={{ margin: "4px 0 10px" }}>Your own fields on every ticket, such as Employee ID or Department. Each one is also a filter in the ticket list.</p>
      <div className="stack" style={{ gap: 10 }}>
        {(l?.fields ?? []).map((f) => (
          <form key={f.id + f.label + f.options.join()} className="row wrap" style={{ gap: 8, alignItems: "flex-start", borderBottom: "1px solid var(--border)", paddingBottom: 10 }}
            onSubmit={(e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget)); save(() => api("PATCH", `/api/ticket-fields/${f.id}`, d), "Field saved"); }}>
            <input name="label" defaultValue={f.label} maxLength={60} required disabled={!admin} aria-label="Field name" style={{ maxWidth: 220 }} />
            <span className="badge b-grey">{KINDS[f.kind]}</span>
            {f.kind === "dropdown" ? <textarea name="options" defaultValue={f.options.join("\n")} rows={3} disabled={!admin} aria-label="Choices, one per line" style={{ maxWidth: 260 }} /> : null}
            {admin ? <><button className="btn sm primary">Save</button>
              <button type="button" className="btn sm ghost" onClick={() => confirm(`Delete the field "${f.label}"? Values already on tickets stay in their history.`) && save(() => api("DELETE", `/api/ticket-fields/${f.id}`), "Field deleted")}><Icon name="trash" /></button></> : null}
          </form>
        ))}
        {!l?.fields.length ? <p className="small muted">No custom fields yet.</p> : null}
        {admin ? <form className="row wrap" style={{ gap: 8, alignItems: "flex-start" }} onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; if (await save(() => api("POST", "/api/ticket-fields", Object.fromEntries(new FormData(f))), "Field added")) { f.reset(); setKind("text"); } }}>
          <input name="label" placeholder="New field, e.g. Department" maxLength={60} required aria-label="New field name" style={{ maxWidth: 220 }} />
          <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} style={{ width: "auto" }} aria-label="Field type">{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          {kind === "dropdown" ? <textarea name="options" rows={3} placeholder={"Choices, one per line\nHR\nAccounts"} required aria-label="Choices" style={{ maxWidth: 260 }} /> : null}
          <button className="btn sm primary"><Icon name="plus" />Add field</button>
        </form> : <p className="small muted">Only admins can change ticket fields.</p>}
      </div>
    </div>
  );
}

/** Senders that never make tickets: an address, or @domain for everyone there. */
function BlockCard() {
  const { act, version, lookups: l } = useUI();
  const admin = l?.me.role === "admin";
  const d = useApi<{ rows: { id: string; pattern: string; created_at: string }[] }>(`/api/blocklist?v=${version}`);
  const [q, setQ] = useState("");
  const save = (fn: () => Promise<unknown>, ok: string) => act(fn, ok).then((r) => { if (r) d.reload(); return r; });
  const rows = (d.data?.rows ?? []).filter((r) => r.pattern.includes(q.trim().toLowerCase()));
  return (
    <div className="card pad">
      <h3>Block list</h3>
      <p className="small muted" style={{ margin: "4px 0 10px" }}>Emails from these senders never create or update tickets. Add an address, or <b>@domain.com</b> to block everyone at that domain. Tickets already made stay.</p>
      {admin ? <form className="row wrap" style={{ gap: 8, alignItems: "flex-start", marginBottom: 10 }} onSubmit={async (e) => { e.preventDefault(); const f = e.currentTarget; const r = await save(() => api("POST", "/api/blocklist", Object.fromEntries(new FormData(f))), "Block list updated") as { added?: number } | null; if (r) f.reset(); }}>
        <textarea name="patterns" rows={3} required placeholder={"One or more, each on its own line\nspam@example.com\n@newsletter.com"} aria-label="Addresses to block" style={{ maxWidth: 360 }} />
        <button className="btn sm primary"><Icon name="plus" />Block</button>
      </form> : <p className="small muted">Only admins can change the block list.</p>}
      {(d.data?.rows.length ?? 0) > 8 ? <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the block list" aria-label="Search the block list" style={{ maxWidth: 360, marginBottom: 8 }} /> : null}
      {!d.data ? <Loading /> : !d.data.rows.length ? <p className="small muted">Nobody is blocked.</p> :
        <div className="stack" style={{ gap: 4 }}>{rows.map((r) => (
          <div key={r.id} className="row between" style={{ borderBottom: "1px solid var(--border)", padding: "4px 0" }}>
            <span className="small">{r.pattern}</span>
            {admin ? <button className="btn sm ghost" aria-label={`Unblock ${r.pattern}`} onClick={() => save(() => api("DELETE", `/api/blocklist/${r.id}`), `Unblocked ${r.pattern}`)}>Unblock</button> : null}
          </div>))}
          <p className="small muted">{d.data.rows.length} blocked</p>
        </div>}
    </div>
  );
}
