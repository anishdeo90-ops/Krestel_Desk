"use client";
// Workflow builder: trigger + ordered steps, saved to the database as you type (debounced).
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, useApi, Icon, Loading, Empty, type Any } from "@/components/kit";
import { useUI, useTitle } from "@/components/shell";

const STEP_TYPES: Record<string, [string, string, string, string]> = {
  collect: ["Ask for information", "collect", "#e3f4f7", "#137a8a"], api: ["Call an external system", "api", "#fff1e3", "#b45f10"],
  cond: ["Branch on a condition", "cond", "#ecebfb", "#5145b8"], respond: ["Send a message", "respond", "#e4eefc", "#2f5aa8"],
  handoff: ["Hand over to a person", "handoff", "#e5f5ec", "#1b7f50"],
};
type Step = { type: string; text: string };

export default function Builder() {
  const { id, wid } = useParams<{ id: string; wid: string }>();
  const { act, menu, toast } = useUI();
  const d = useApi<Any>(`/api/ai/workflows/${wid}`);
  const [w, setW] = useState<{ name: string; trigger: string; steps: Step[]; status: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState<"" | "saving" | "saved" | "error">("");
  const pending = useRef<Record<string, unknown>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { if (d.data && !w) setW({ name: d.data.name, trigger: d.data.trigger, steps: d.data.steps, status: d.data.status }); }, [d.data, w]);
  useTitle(<Link href={`/ai/${id}/workflows`} className="t" style={{ color: "var(--accent)" }}>{d.data?.ai_agents?.name ?? "Workflows"}</Link>, [d.data?.ai_agents?.name]);

  const flush = async () => {
    clearTimeout(timer.current);
    const body = pending.current;
    if (!Object.keys(body).length) return true;
    pending.current = {};
    setSaving("saving");
    try { await api("PATCH", `/api/ai/workflows/${wid}`, body); setSaving("saved"); return true; }
    catch (e) { setSaving("error"); toast((e as Error).message, true); return false; }
  };
  useEffect(() => () => { flush(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const update = (patch: Partial<NonNullable<typeof w>>, immediate = false) => {
    setW((cur) => {
      const next = { ...cur!, ...patch };
      if (patch.name !== undefined) pending.current.name = next.name;
      if (patch.trigger !== undefined) pending.current.trigger = next.trigger;
      if (patch.steps !== undefined) pending.current.steps = next.steps;
      return next;
    });
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, immediate ? 0 : 700);
  };

  if (d.error) return <div className="card"><Empty icon="layers" title="Workflow not found"><p>{d.error}</p><Link className="btn" href={`/ai/${id}/workflows`}>Back</Link></Empty></div>;
  if (!w) return <Loading />;

  const setStep = (i: number, text: string) => update({ steps: w.steps.map((s, j) => (j === i ? { ...s, text } : s)) });
  const insert = (at: number, type: string) => update({ steps: [...w.steps.slice(0, at), { type, text: "" }, ...w.steps.slice(at)] }, true);
  const plus = (i: number) => (
    <>
      <div className="link" />
      <button className="addstep" aria-label="Add a step here" onClick={(e) => menu(e, <>
        <div className="hdr">Add a step</div>
        {Object.entries(STEP_TYPES).map(([k, [label, ic, bg, fg]]) => (
          <button key={k} onClick={() => insert(i, k)}><span style={{ width: 26, height: 26, borderRadius: 6, display: "grid", placeItems: "center", background: bg, color: fg }}><Icon name={ic} size={15} /></span>{label}</button>
        ))}
      </>)}><Icon name="plus" size={14} /></button>
      {i < w.steps.length ? <div className="link" /> : null}
    </>
  );
  const publish = async () => {
    if (!(await flush())) return;
    const status = w.status === "live" ? "draft" : "live";
    const r = await act(() => api("PATCH", `/api/ai/workflows/${wid}`, { status }), status === "live" ? "Workflow is live" : "Workflow moved to draft");
    if (r) setW({ ...w, status });
  };

  return (
    <div className="card" style={{ overflow: "hidden" }}>
      <div className="row wrap" style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)" }}>
        <Link className="icon-btn bordered" href={`/ai/${id}/workflows`} aria-label="Back to workflows"><Icon name="left" /></Link>
        <input value={w.name} aria-label="Workflow name" maxLength={120} style={{ maxWidth: 420, fontWeight: 600, fontSize: 16, borderColor: "transparent" }}
          onChange={(e) => update({ name: e.target.value || "Untitled workflow" })} />
        <span className={`badge ${w.status === "live" ? "b-live" : "b-grey"}`}>● {w.status === "live" ? "Live" : "Draft"}</span>
        <span className="small muted">{saving === "saving" ? "Saving…" : saving === "saved" ? "All changes saved" : saving === "error" ? "Not saved" : ""}</span>
        <span className="grow" />
        <button className={`btn ${w.status === "live" ? "" : "primary"}`} onClick={publish}>{w.status === "live" ? "Move to draft" : "Publish"}</button>
      </div>
      <div className="canvas">
        <div className="flow" style={{ transform: `scale(${zoom})` }}>
          <div className="node"><span className="ic" style={{ background: "#fde9e6", color: "#c0453a" }}><Icon name="spark" /></span>
            <div className="grow"><div className="small muted" style={{ fontWeight: 600 }}>Start when the customer…</div>
              <textarea rows={2} aria-label="Trigger" maxLength={500} placeholder="e.g. asks to cancel their subscription" value={w.trigger} onChange={(e) => update({ trigger: e.target.value })} /></div></div>
          {plus(0)}
          {w.steps.map((s, i) => { const [label, ic, bg, fg] = STEP_TYPES[s.type] ?? STEP_TYPES.respond;
            return (
              <div key={i} style={{ display: "contents" }}>
                <div className="node"><span className="ic" style={{ background: bg, color: fg }}><Icon name={ic} /></span>
                  <div className="grow">
                    <div className="row between"><span className="small muted" style={{ fontWeight: 600 }}>{i + 1}. {label}</span>
                      <button className="icon-btn" style={{ width: 28, height: 28 }} aria-label="Remove step" onClick={() => update({ steps: w.steps.filter((_, j) => j !== i) }, true)}><Icon name="x" size={15} /></button></div>
                    <textarea rows={2} aria-label={`Step ${i + 1} text`} value={s.text} maxLength={1000} onChange={(e) => setStep(i, e.target.value)} />
                  </div></div>
                {plus(i + 1)}
              </div>
            ); })}
        </div>
        <div className="zoombar">
          <button className="icon-btn" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(1)))}><Icon name="zout" /></button>
          <b style={{ minWidth: 44, textAlign: "center" }}>{Math.round(zoom * 100)}%</b>
          <button className="icon-btn" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(1)))}><Icon name="zin" /></button>
          <button className="btn sm ghost" onClick={() => setZoom(1)}>Reset</button>
        </div>
      </div>
    </div>
  );
}
