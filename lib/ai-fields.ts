import { HttpError, text } from "@/lib/api";
import type { AgentConfig } from "@/lib/ai-engine";

export const LANGUAGES = ["English", "Hindi", "Spanish", "French", "German", "Arabic", "Portuguese"] as const;
export const TONES = ["Friendly", "Professional", "Casual", "Formal"] as const;
export const LENGTHS = ["Short", "Medium", "Detailed"] as const;
export const STEP_TYPES = ["collect", "api", "cond", "respond", "handoff"] as const;

/** Validates a partial config update and merges it onto the current config. */
export function mergeConfig(current: AgentConfig, b: Record<string, unknown>): AgentConfig {
  const c = { ...current };
  if ("languages" in b) {
    if (!Array.isArray(b.languages) || !b.languages.length || b.languages.some((l) => !LANGUAGES.includes(l)))
      throw new HttpError(400, "Pick at least one supported language");
    c.languages = b.languages as string[];
  }
  if ("tone" in b) { if (!TONES.includes(b.tone as never)) throw new HttpError(400, "Unknown tone"); c.tone = b.tone as string; }
  if ("length" in b) { if (!LENGTHS.includes(b.length as never)) throw new HttpError(400, "Unknown answer length"); c.length = b.length as string; }
  if ("fallback" in b) c.fallback = text(b.fallback, "Fallback message", { required: true, max: 500 })!;
  if ("handoffMsg" in b) c.handoffMsg = text(b.handoffMsg, "Handover message", { required: true, max: 500 })!;
  if ("handoffAfter" in b) {
    const n = Number(b.handoffAfter);
    if (!Number.isInteger(n) || n < 1 || n > 10) throw new HttpError(400, "Hand over after 1 to 10 unanswered questions");
    c.handoffAfter = n;
  }
  if ("displayName" in b) c.displayName = text(b.displayName, "Name", { required: true, max: 40 })!;
  if ("avatar" in b) c.avatar = text(b.avatar, "Avatar", { required: true, max: 8 })!;
  return c;
}

export function stepsField(v: unknown) {
  if (!Array.isArray(v) || v.length > 30) throw new HttpError(400, "Steps must be a list of up to 30 steps");
  return v.map((s, i) => {
    const o = s as { type?: unknown; text?: unknown };
    if (!STEP_TYPES.includes(o?.type as never)) throw new HttpError(400, `Step ${i + 1} has an unknown type`);
    return { type: o.type as string, text: String(o.text ?? "").slice(0, 1000) };
  });
}

/** Rejects addresses on this machine or a private network (the server fetches them). */
export function publicUrl(raw: unknown): URL {
  let u: URL;
  try { u = new URL(String(raw ?? "").trim()); } catch { throw new HttpError(400, "That isn't a valid web address"); }
  if (!["http:", "https:"].includes(u.protocol)) throw new HttpError(400, "Only http and https pages can be added");
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[?::1\]?$|\[?f[cd])/.test(h))
    throw new HttpError(400, "Private or local addresses can't be added");
  return u;
}
