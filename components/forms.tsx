"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, useApi, cap, type Any } from "@/components/kit";
import { useUI } from "@/components/shell";

const formData = (e: React.FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;

function Actions({ busy, label, onCancel, left }: { busy: boolean; label: string; onCancel: () => void; left?: React.ReactNode }) {
  return (
    <div className="actions" style={{ justifyContent: left ? "space-between" : "flex-end" }}>
      {left ?? null}
      <div className="row">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={busy}>{busy ? "Saving…" : label}</button>
      </div>
    </div>
  );
}

export function NewTicketForm({ contactId }: { contactId?: string }) {
  const { lookups: l, act, closeAll } = useUI();
  const router = useRouter();
  const contacts = useApi<{ rows: Any[] }>("/api/contacts?page=0");
  const [q, setQ] = useState("");
  const search = useApi<{ rows: Any[] }>(q.trim().length >= 2 ? `/api/contacts?q=${encodeURIComponent(q)}` : null);
  const list = (q.trim().length >= 2 ? search.data?.rows : contacts.data?.rows) ?? [];
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = formData(e);
    setBusy(true);
    const t = await act(() => api("POST", "/api/tickets", { ...f, assignee_id: f.assignee_id || null, group_id: f.group_id || null, type_id: f.type_id || null, priority: f.priority || null }), "Ticket created");
    setBusy(false);
    if (t) { closeAll(); router.push(`/tickets/${t.id}`); }
  };
  return (
    <>
      <h2>New ticket</h2>
      <form className="stack" onSubmit={submit}>
        {contactId ? <input type="hidden" name="contact_id" value={contactId} /> : <>
          <label className="field">Find contact<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a name or email" /></label>
          <label className="field">Contact
            <select name="contact_id" required defaultValue="">
              <option value="" disabled>{list.length ? "Choose a contact…" : "No contacts match — create one first"}</option>
              {list.map((c) => <option key={c.id} value={c.id}>{c.full_name} — {c.email}</option>)}
            </select>
          </label>
        </>}
        <label className="field">Subject<input name="subject" required maxLength={250} /></label>
        <label className="field">What the customer needs<textarea name="body" rows={5} required /></label>
        <div className="grid3">
          <label className="field">Priority<select name="priority" defaultValue=""><option value="">Detect from text</option>{l?.priorities.map((p) => <option key={p} value={p}>{cap(p)}</option>)}</select></label>
          <label className="field">Status<select name="status" defaultValue="open">{l?.statuses.map((s) => <option key={s} value={s}>{cap(s)}</option>)}</select></label>
          <label className="field">Agent<select name="assignee_id" defaultValue=""><option value="">Unassigned</option>{l?.agents.filter((a) => a.is_active).map((a) => <option key={a.id} value={a.id}>{a.full_name || a.email}</option>)}</select></label>
        </div>
        <div className="grid3">
          <label className="field">Group<select name="group_id" defaultValue=""><option value="">None</option>{l?.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
          <label className="field">Type<select name="type_id" defaultValue=""><option value="">None</option>{l?.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          <label className="field">Source<select name="channel" defaultValue="phone">{l?.channels.map((c) => <option key={c} value={c}>{cap(c)}</option>)}</select></label>
        </div>
        <Actions busy={busy} label="Create ticket" onCancel={closeAll} />
      </form>
    </>
  );
}

/** Create (no contact) or edit (with contact) form. */
export function ContactForm({ contact, onSaved }: { contact?: Any; onSaved?: () => void }) {
  const { act, closeAll } = useUI();
  const companies = useApi<{ rows: Any[] }>("/api/companies");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = formData(e);
    const body = { full_name: f.full_name, email: f.email, phone: f.phone, title: f.title, company_id: f.company_id || null, is_vip: f.is_vip === "on" };
    setBusy(true);
    const ok = await act(() => contact ? api("PATCH", `/api/contacts/${contact.id}`, body) : api("POST", "/api/contacts", body), contact ? "Contact saved" : "Contact created");
    setBusy(false);
    if (ok) { if (onSaved) onSaved(); else closeAll(); }
  };
  const remove = async () => {
    if (!confirm(`Delete ${contact.full_name}? Their tickets are kept without a contact. This can't be undone.`)) return;
    if (await act(() => api("DELETE", `/api/contacts/${contact.id}`), "Contact deleted")) closeAll();
  };
  return (
    <>
      {contact ? null : <h2>New contact</h2>}
      <form className="stack" onSubmit={submit} key={contact?.updated_at ?? "new"}>
        <label className="field">Full name<input name="full_name" required maxLength={200} defaultValue={contact?.full_name ?? ""} /></label>
        <div className="grid2">
          <label className="field">Email<input name="email" type="email" required defaultValue={contact?.email ?? ""} /></label>
          <label className="field">Phone<input name="phone" type="tel" defaultValue={contact?.phone ?? ""} /></label>
        </div>
        <div className="grid2">
          <label className="field">Job title<input name="title" defaultValue={contact?.title ?? ""} /></label>
          <label className="field">Company
            <select name="company_id" defaultValue={contact?.company_id ?? ""}>
              <option value="">None</option>
              {companies.data?.rows.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
        <label className="check"><input type="checkbox" name="is_vip" defaultChecked={!!contact?.is_vip} /> VIP contact</label>
        <Actions busy={busy} label={contact ? "Save" : "Create contact"} onCancel={closeAll}
          left={contact ? <button type="button" className="btn danger" onClick={remove}>Delete</button> : <span />} />
      </form>
    </>
  );
}

export function CompanyForm({ company, onSaved }: { company?: Any; onSaved?: () => void }) {
  const { act, closeAll } = useUI();
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = formData(e);
    setBusy(true);
    const ok = await act(() => company ? api("PATCH", `/api/companies/${company.id}`, f) : api("POST", "/api/companies", f), company ? "Company saved" : "Company created");
    setBusy(false);
    if (ok) { if (onSaved) onSaved(); else closeAll(); }
  };
  const remove = async () => {
    if (!confirm(`Delete ${company.name}? Its contacts are kept. This can't be undone.`)) return;
    if (await act(() => api("DELETE", `/api/companies/${company.id}`), "Company deleted")) closeAll();
  };
  return (
    <>
      {company ? null : <h2>New company</h2>}
      <form className="stack" onSubmit={submit} key={company?.updated_at ?? "new"}>
        <label className="field">Name<input name="name" required maxLength={200} defaultValue={company?.name ?? ""} /></label>
        <label className="field">Domain<input name="domain" placeholder="example.com" defaultValue={company?.domain ?? ""} /></label>
        <Actions busy={busy} label={company ? "Save" : "Create company"} onCancel={closeAll}
          left={company ? <button type="button" className="btn danger" onClick={remove}>Delete</button> : <span />} />
      </form>
    </>
  );
}

export function NewAgentForm() {
  const { act, closeAll } = useUI();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const a = await act(() => api("POST", "/api/ai/agents", formData(e)), "AI agent created");
    setBusy(false);
    if (a) { closeAll(); router.push(`/ai/${a.id}/overview`); }
  };
  return (
    <>
      <h2>New AI agent</h2>
      <form className="stack" onSubmit={submit}>
        <label className="field">Name<input name="name" required maxLength={80} placeholder="e.g. Returns assistant" /></label>
        <Actions busy={busy} label="Create" onCancel={closeAll} />
      </form>
    </>
  );
}
