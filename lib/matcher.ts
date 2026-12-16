// Answer selection for AI agents: scores the customer's message against the
// agent's knowledge (Q&As, articles, fetched pages, text files) and live
// workflow triggers.
// ponytail: word-overlap retrieval, no language model. Swap pickAnswer() for an
// LLM call (e.g. Claude with these passages as context) when an API key is added.

const STOP = new Set(
  ("the and for you your how can what with this that are was our from have does did not any about when where who why will " +
    "would could should there their them they into out get got just also than then its customer customers ask asks want wants " +
    "need needs please hello thanks thank help").split(" ")
);

export function words(s: string): Set<string> {
  return new Set(
    (s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])
      .filter((w) => !STOP.has(w))
      .map((w) => w.replace(/(ing|ed|es|s)$/, ""))
  );
}

export function score(query: string, text: string): number {
  const a = words(query), b = words(text);
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n;
}

export type Knowledge = { id: string; kind: "url" | "file" | "qa" | "article"; title: string; content: string };
export type Workflow = { id: string; name: string; trigger: string; steps: { type: string; text: string }[] };
export type Answer =
  | { kind: "text"; text: string; source: { kind: string; id: string; title: string } }
  | { kind: "workflow"; workflow: Workflow }
  | null;

/** Splits long text into paragraph-sized passages so one relevant paragraph can be quoted. */
export function passages(text: string, max = 600): string[] {
  const parts = text.split(/\n\s*\n|(?<=[.!?])\s{2,}/).map((p) => p.trim()).filter((p) => p.length > 30);
  const out: string[] = [];
  for (const p of parts.length ? parts : [text.trim()]) {
    for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max));
  }
  return out.filter(Boolean);
}

export function pickAnswer(query: string, knowledge: Knowledge[], workflows: Workflow[]): Answer {
  let best: { s: number; a: Exclude<Answer, null> } | null = null;
  const consider = (s: number, a: Exclude<Answer, null>) => { if (s >= 1 && (!best || s > best.s)) best = { s, a }; };

  for (const w of workflows) consider(score(query, w.trigger) * 1.2, { kind: "workflow", workflow: w });
  for (const k of knowledge) {
    const source = { kind: k.kind, id: k.id, title: k.title };
    if (k.kind === "qa") consider(score(query, k.title), { kind: "text", text: k.content, source });
    else if (k.kind === "article") consider(score(query, k.title) + score(query, k.content) * 0.3, { kind: "text", text: k.content, source });
    else for (const p of passages(k.content)) consider(score(query, p) * 0.8, { kind: "text", text: p, source });
  }
  return best ? (best as { a: Exclude<Answer, null> }).a : null;
}

/** Pulls readable text out of an HTML page. */
export function htmlToText(html: string): { title: string; text: string } {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim();
  const text = html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|br|tr|section|article|table)>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n\s*\n\s*(\n\s*)+/g, "\n\n")
    .trim();
  return { title: title.replace(/\s+/g, " "), text };
}
