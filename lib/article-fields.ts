import { text, oneOf } from "@/lib/api";

/** Validates article fields from a request body (only the keys present). */
export function articleFields(b: Record<string, unknown>, creating: boolean) {
  const f: Record<string, unknown> = {};
  if (creating || "title" in b) f.title = text(b.title, "Title", { required: true, max: 200 });
  if (creating || "body" in b) f.body = text(b.body, "Article", { required: true, max: 100000 });
  if ("folder" in b) f.folder = text(b.folder, "Folder", { max: 80 });
  if ("status" in b) f.status = oneOf(b.status, "Status", ["draft", "published"] as const);
  return f;
}
