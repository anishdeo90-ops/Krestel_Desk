// Custom ticket fields: definitions per organization, and checking the values agents enter.
import { HttpError } from "@/lib/api";

export const FIELD_KINDS = ["text", "dropdown", "number", "date", "checkbox"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];
export type TicketField = { id: string; label: string; kind: FieldKind; options: string[] };

/** A value for one field, cleaned; null clears it. */
export function fieldValue(f: TicketField, v: unknown): string | number | boolean | null {
  if (v === null || v === undefined || v === "") return null;
  switch (f.kind) {
    case "checkbox": return v === true || v === "true";
    case "number": { const n = Number(v); if (!Number.isFinite(n)) throw new HttpError(400, `${f.label} must be a number`); return n; }
    case "date": { const s = String(v); if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw new HttpError(400, `${f.label} must be a date`); return s; }
    case "dropdown": { const s = String(v); if (!f.options.includes(s)) throw new HttpError(400, `${f.label}: "${s}" is not one of its choices`); return s; }
    default: { const s = String(v).trim(); if (s.length > 500) throw new HttpError(400, `${f.label} is too long`); return s || null; }
  }
}
