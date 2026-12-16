"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, useApi, Icon, Avatar, Loading, ErrorBox, download, plural, qs, type Any } from "@/components/kit";
import { useUI, useTitle } from "@/components/shell";
import { ContactDrawer, CompanyDrawer } from "@/components/records";
import { ContactForm } from "@/components/forms";

export default function Contacts() {
  const sp = useSearchParams();
  const router = useRouter();
  const { version, drawer, modal, act, toast } = useUI();
  const q = sp.get("q") ?? "";
  const page = Number(sp.get("page")) || 0;
  const [text, setText] = useState(q);
  const d = useApi<{ rows: Any[]; total: number; perPage: number }>(`/api/contacts${qs({ q, page, v: version })}`);
  const file = useRef<HTMLInputElement>(null);
  useTitle(<><span className="t">Contacts</span>{d.data ? <span className="count">{d.data.total}</span> : null}</>, [d.data?.total]);

  // Debounced search, kept in the URL.
  useEffect(() => {
    if (text === q) return;
    const t = setTimeout(() => router.replace(`/contacts${qs({ q: text })}`), 300);
    return () => clearTimeout(t);
  }, [text, q, router]);
  // Deep link from search: /contacts?open=<id>
  const open = sp.get("open");
  useEffect(() => { if (open) drawer(<ContactDrawer id={open} />); }, [open, drawer]);

  const importCsv = async (f: File | undefined) => {
    if (!f) return;
    const fd = new FormData();
    fd.append("file", f);
    const r = await act(() => api("POST", "/api/contacts/import", fd));
    if (r) toast(`Imported ${plural(r.created, "contact")}${r.skipped.length ? `, skipped ${r.skipped.length} (${r.skipped.slice(0, 3).map((s: Any) => s.reason ?? s).join("; ")})` : ""}`, false);
    if (file.current) file.current.value = "";
  };
  const total = d.data?.total ?? 0, per = d.data?.perPage ?? 50, rows = d.data?.rows ?? [];

  return (
    <div className="listpage nofilter">
      <div className="list" style={{ border: 0 }}>
        <div className="toolbar">
          <div className="searchbox" style={{ width: "min(340px,100%)" }}><Icon name="search" />
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search name, email, phone, title" aria-label="Search contacts" /></div>
          <div className="pager">
            <button className="btn sm" onClick={() => download("/api/contacts/export").catch((e) => toast(e.message, true))}><Icon name="download" />Export</button>
            <label className="btn sm" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && file.current?.click()}><Icon name="upload" />Import
              <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => importCsv(e.target.files?.[0])} /></label>
            <button className="btn sm primary" onClick={() => modal(<ContactForm />)}><Icon name="plus" />New contact</button>
          </div>
        </div>
        {d.error ? <ErrorBox error={d.error} retry={d.reload} /> : !d.data ? <Loading /> : (
          <div className="tablewrap"><table>
            <thead><tr><th>Contact</th><th>Title</th><th>Company</th><th>Email</th><th>Phone</th><th>Tickets</th></tr></thead>
            <tbody>
              {rows.length ? rows.map((c) => (
                <tr key={c.id}>
                  <td className="name"><span className="row"><Avatar name={c.full_name} small />
                    <button className="linkish" onClick={() => drawer(<ContactDrawer id={c.id} />)}>{c.full_name || c.email}</button>
                    {c.is_vip ? <span className="badge b-due">VIP</span> : null}</span></td>
                  <td>{c.title || <span className="faint">—</span>}</td>
                  <td>{c.companies ? <button className="linkish" style={{ fontWeight: 400 }} onClick={() => drawer(<CompanyDrawer id={c.companies.id} />)}>{c.companies.name}</button> : <span className="faint">—</span>}</td>
                  <td>{c.email}</td>
                  <td>{c.phone || <span className="faint">—</span>}</td>
                  <td>{c.tickets?.[0]?.count ? <Link href={`/tickets?view=all&contact=${c.id}`}>{c.tickets[0].count}</Link> : 0}</td>
                </tr>
              )) : <tr><td colSpan={6}><div className="empty"><h2>No contacts found</h2><p>{q ? "Try a different search." : "Add your first contact or import a CSV with name and email columns."}</p></div></td></tr>}
            </tbody>
          </table></div>
        )}
        {total > per ? (
          <div className="row" style={{ justifyContent: "flex-end", padding: 12 }}>
            <span className="small muted">{page * per + 1}–{page * per + rows.length} of {total}</span>
            <button className="icon-btn bordered" aria-label="Previous page" disabled={!page} onClick={() => router.push(`/contacts${qs({ q, page: page - 1 })}`)}><Icon name="left" /></button>
            <button className="icon-btn bordered" aria-label="Next page" disabled={(page + 1) * per >= total} onClick={() => router.push(`/contacts${qs({ q, page: page + 1 })}`)}><Icon name="right" /></button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
