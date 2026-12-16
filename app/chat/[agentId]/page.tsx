"use client";
// Public website chat: no login. The visitor gives name + email so a handover can become a ticket.
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, type Any } from "@/components/kit";

export default function PublicChat() {
  const { agentId } = useParams<{ agentId: string }>();
  const key = `kestrel-chat-${agentId}`;
  const [agent, setAgent] = useState<{ displayName: string; avatar: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conv, setConv] = useState<{ id: string; messages: Any[]; handedOver: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api("GET", `/api/public/chat/${agentId}`).then(setAgent).catch((e) => setError(e.message));
    const saved = localStorage.getItem(key);
    if (saved) api("GET", `/api/public/conversations/${saved}`).then((r) => setConv({ id: saved, ...r })).catch(() => localStorage.removeItem(key));
  }, [agentId, key]);
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight); }, [conv?.messages.length]);

  const start = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api("POST", `/api/public/chat/${agentId}`, Object.fromEntries(new FormData(e.currentTarget)));
      localStorage.setItem(key, r.id);
      setConv({ id: r.id, messages: r.messages, handedOver: false });
      setError(null);
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };
  const send = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem("m") as HTMLInputElement, text = input.value.trim();
    if (!text || !conv) return;
    input.value = "";
    setBusy(true);
    try {
      const r = await api("POST", `/api/public/conversations/${conv.id}`, { text });
      setConv({ id: conv.id, ...r });
      setError(null);
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
    input.focus();
  };

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: "var(--surface)" }}>
      <header className="row" style={{ padding: "12px 16px", background: "var(--accent)", color: "#fff" }}>
        <span style={{ fontSize: 22 }}>{agent?.avatar ?? "💬"}</span><b>{agent?.displayName ?? "Chat"}</b>
        {conv ? <button className="btn sm" style={{ marginLeft: "auto" }} onClick={() => { localStorage.removeItem(key); setConv(null); }}>New chat</button> : null}
      </header>
      {error && !agent ? <div className="pad"><div className="errbox">{error}</div></div> : !conv ? (
        <form className="pad stack" onSubmit={start}>
          <p className="muted" style={{ margin: 0 }}>Tell us who you are so our team can follow up if needed.</p>
          {error ? <div className="errbox">{error}</div> : null}
          <label className="field">Your name<input name="name" required maxLength={100} autoComplete="name" /></label>
          <label className="field">Email<input name="email" type="email" required autoComplete="email" /></label>
          <button className="btn primary" style={{ justifyContent: "center" }} disabled={busy || !agent}>Start chat</button>
        </form>
      ) : (
        <>
          <div className="chatlog" ref={log} aria-live="polite">
            {conv.messages.map((m) => <div key={m.id} className={`bub ${m.role === "user" ? "me" : m.role === "bot" ? "bot" : "sys"}`}>{m.body}</div>)}
            {busy ? <div className="bub sys">…</div> : null}
          </div>
          {error ? <div className="errbox small" style={{ margin: 8 }}>{error}</div> : null}
          <form className="chatin" onSubmit={send}>
            <input name="m" autoComplete="off" placeholder={conv.handedOver ? "Our team will reply by email — add more detail here" : "Type your message…"} aria-label="Message" disabled={busy} />
            <button className="btn primary" disabled={busy}>Send</button>
          </form>
        </>
      )}
    </div>
  );
}
