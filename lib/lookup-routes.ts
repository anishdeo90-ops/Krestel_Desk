// Create / rename / delete for simple name lookups (groups, ticket types). Admin only.
import { route, readJson, text, audit, must, uuid, requireAdmin, HttpError } from "@/lib/api";

export function lookupRoutes(table: "groups" | "ticket_types", entity: string, label: string) {
  const nameOf = async (b: Record<string, unknown>) => text(b.name, "Name", { required: true, max: 80 });
  const fail = (error: { code?: string; message: string } | null) => {
    if (error?.code === "23505") throw new HttpError(409, `That ${label} already exists`);
    if (error) throw new HttpError(400, error.message);
  };
  return {
    POST: route(async (req, ctx) => {
      requireAdmin(ctx);
      const name = await nameOf(await readJson(req));
      const { data, error } = await ctx.db.from(table).insert({ name }).select("id, name").single();
      fail(error);
      await audit(ctx, entity, data!.id, "create", null, { name });
      return data;
    }),
    PATCH: route<{ id: string }>(async (req, ctx, { id }) => {
      requireAdmin(ctx);
      uuid(id, label, { required: true });
      const before = must(await ctx.db.from(table).select("id, name").eq("id", id).single(), `${label} not found`);
      const name = await nameOf(await readJson(req));
      const { data, error } = await ctx.db.from(table).update({ name }).eq("id", id).select("id, name").single();
      fail(error);
      await audit(ctx, entity, id, "update", { name: before.name }, { name });
      return data;
    }),
    DELETE: route<{ id: string }>(async (_req, ctx, { id }) => {
      requireAdmin(ctx);
      uuid(id, label, { required: true });
      const before = must(await ctx.db.from(table).select("id, name").eq("id", id).single(), `${label} not found`);
      const { error } = await ctx.db.from(table).delete().eq("id", id);
      fail(error);
      await audit(ctx, entity, id, "delete", before, null);
      return { ok: true };
    }),
  };
}
