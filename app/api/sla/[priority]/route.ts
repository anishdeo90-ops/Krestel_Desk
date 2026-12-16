import { route, readJson, oneOf, requireAdmin, audit, must, HttpError } from "@/lib/api";
import { PRIORITIES } from "@/lib/tickets";

const minutes = (v: unknown, field: string) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 60 * 24 * 90) throw new HttpError(400, `${field} must be between 1 minute and 90 days`);
  return n;
};

// PATCH /api/sla/:priority {first_response_minutes, resolution_minutes} (admins)
// Applies to tickets created from now on; existing deadlines are kept.
export const PATCH = route<{ priority: string }>(async (req, ctx, { priority }) => {
  requireAdmin(ctx);
  oneOf(priority, "Priority", PRIORITIES);
  const b = await readJson(req);
  const patch = {
    first_response_minutes: minutes(b.first_response_minutes, "First response"),
    resolution_minutes: minutes(b.resolution_minutes, "Resolution"),
  };
  if (patch.resolution_minutes < patch.first_response_minutes) throw new HttpError(400, "Resolution can't be sooner than first response");
  const before = must(await ctx.db.from("sla_policies").select("first_response_minutes, resolution_minutes").eq("priority", priority).single(), "No SLA policy for that priority");
  const data = must(await ctx.db.from("sla_policies").update(patch).eq("priority", priority).select("*").single());
  await audit(ctx, "sla_policy", priority, "update", before, patch);
  return data;
});
