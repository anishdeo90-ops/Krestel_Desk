import { route, readJson, text, oneOf, uuid, audit, must, HttpError, type Ctx } from "@/lib/api";
import { htmlToText } from "@/lib/matcher";
import { publicUrl } from "@/lib/ai-fields";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_FILE = 10 * 1024 * 1024;
const TEXT_EXT = /\.(txt|md|csv)$/i;
const ALLOWED_EXT = /\.(txt|md|csv|pdf|docx)$/i;

// POST /api/ai/agents/:id/knowledge
//   JSON {kind:"url", url} | {kind:"qa", question, answer} | {kind:"article", article_id}
//   multipart file=<file>   (PDF, DOCX, TXT, MD, CSV up to 10 MB)
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  uuid(id, "AI agent", { required: true });
  must(await ctx.db.from("ai_agents").select("id").eq("id", id).single(), "AI agent not found");
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) return addFile(req, ctx, id);

  const b = await readJson(req);
  const kind = oneOf(b.kind, "Kind", ["url", "qa", "article"] as const);
  let row: Record<string, unknown>;

  if (kind === "qa") {
    row = { kind, title: text(b.question, "Question", { required: true, max: 300 }), content: text(b.answer, "Answer", { required: true, max: 5000 }) };
  } else if (kind === "article") {
    const a = must(await ctx.db.from("articles").select("id, title, body, status").eq("id", uuid(b.article_id, "Article", { required: true })).single(), "Article not found");
    if (a.status !== "published") throw new HttpError(400, "Only published articles can be used");
    row = { kind, title: a.title, content: a.body, article_id: a.id };
  } else {
    const url = publicUrl(b.url);
    let res: Response;
    try {
      res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "KestrelDesk/1.0 (knowledge import)" } });
    } catch {
      throw new HttpError(400, "Couldn't reach that page");
    }
    if (!res.ok) throw new HttpError(400, `That page answered with ${res.status}`);
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/(html|plain)/.test(type)) throw new HttpError(400, "Only web pages (HTML or plain text) can be read");
    const raw = (await res.text()).slice(0, 2_000_000);
    const { title, text: body } = type.includes("html") ? htmlToText(raw) : { title: "", text: raw };
    if (body.length < 20) throw new HttpError(400, "That page has no readable text");
    row = { kind, title: title || url.toString(), url: url.toString(), content: body.slice(0, 200_000) };
  }

  const { data, error } = await ctx.db.from("ai_knowledge").insert({ ...row, agent_id: id, created_by: ctx.me.id }).select("id, kind, title, url, status").single();
  if (error?.code === "23505") throw new HttpError(409, "This article is already in the agent's knowledge");
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "ai_agent", id, `knowledge_add`, null, { knowledge_id: data.id, kind, title: data.title });
  return data;
});

async function addFile(req: Request, ctx: Ctx, agentId: string) {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a file");
  if (file.size > MAX_FILE) throw new HttpError(400, "Files must be 10 MB or smaller");
  if (!ALLOWED_EXT.test(file.name)) throw new HttpError(400, "Supported files: PDF, DOCX, TXT, MD, CSV");

  const path = `${agentId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
  const { error: upErr } = await createAdminClient().storage.from("knowledge").upload(path, file, { contentType: file.type || "application/octet-stream" });
  if (upErr) throw new HttpError(400, `Upload failed: ${upErr.message}`);

  // Text files become searchable now; PDF/DOCX are stored (text extraction needs a parser library).
  const readable = TEXT_EXT.test(file.name);
  const content = readable ? (await file.text()).slice(0, 200_000) : "";
  const { data, error } = await ctx.db.from("ai_knowledge").insert({
    agent_id: agentId, kind: "file", title: file.name, content, storage_path: path, size_bytes: file.size,
    status: readable ? "ready" : "stored", created_by: ctx.me.id,
  }).select("id, kind, title, status").single();
  if (error) throw new HttpError(400, error.message);
  await audit(ctx, "ai_agent", agentId, "knowledge_add", null, { knowledge_id: data.id, kind: "file", title: file.name, size: file.size });
  return data;
}
