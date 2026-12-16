"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApi, Icon, Loading, ErrorBox, qs, type Any } from "@/components/kit";
import { useUI, useTitle } from "@/components/shell";
import { CompanyDrawer } from "@/components/records";
import { CompanyForm } from "@/components/forms";

export default function Companies() {
  const sp = useSearchParams();
  const { version, drawer, modal } = useUI();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(text), 300); return () => clearTimeout(t); }, [text]);
  const d = useApi<{ rows: Any[] }>(`/api/companies${qs({ q, v: version })}`);
  useTitle(<><span className="t">Companies</span>{d.data ? <span className="count">{d.data.rows.length}</span> : null}</>, [d.data?.rows.length]);
  const open = sp.get("open");
  useEffect(() => { if (open) drawer(<CompanyDrawer id={open} />); }, [open, drawer]);

  return (
    <div className="listpage nofilter">
      <div className="list" style={{ border: 0 }}>
        <div className="toolbar">
          <div className="searchbox" style={{ width: "min(340px,100%)" }}><Icon name="search" />
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search companies" aria-label="Search companies" /></div>
          <div className="pager"><button className="btn sm primary" onClick={() => modal(<CompanyForm />)}><Icon name="plus" />New company</button></div>
        </div>
        {d.error ? <ErrorBox error={d.error} retry={d.reload} /> : !d.data ? <Loading /> : (
          <div className="tablewrap"><table>
            <thead><tr><th>Company</th><th>Domain</th><th>Contacts</th><th>Open tickets</th></tr></thead>
            <tbody>
              {d.data.rows.length ? d.data.rows.map((o) => (
                <tr key={o.id}>
                  <td className="name"><span className="row"><span className="avatar sm" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Icon name="companies" size={15} /></span>
                    <button className="linkish" onClick={() => drawer(<CompanyDrawer id={o.id} />)}>{o.name}</button></span></td>
                  <td>{o.domain || <span className="faint">—</span>}</td>
                  <td>{o.contact_count}</td>
                  <td>{o.open_tickets}</td>
                </tr>
              )) : <tr><td colSpan={4}><div className="empty"><h2>No companies found</h2><p>{q ? "Try a different search." : "Create one, or import contacts with a company column."}</p></div></td></tr>}
            </tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}
