import { NextResponse } from "next/server";
import { runIngestion } from "@/lib/ingest";

// GET|POST /api/ingest — for a scheduler (cron). Needs x-ingest-secret or Bearer CRON_SECRET.
async function handle(req: Request) {
  const secret = req.headers.get("x-ingest-secret");
  const bearer = req.headers.get("authorization")?.replace(/^Bearer /, "");
  const ok = (process.env.INGEST_SECRET && secret === process.env.INGEST_SECRET) ||
    (process.env.CRON_SECRET && bearer === process.env.CRON_SECRET);
  if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    // Optional history import for one organization: ?org=<id>&since=YYYY-MM-DD (whole threads, unassigned, no notifications).
    const u = new URL(req.url);
    const org = u.searchParams.get("org"), since = u.searchParams.get("since");
    if (org || since) {
      const ms = Date.parse(`${since}T00:00:00+05:30`); // the date in India time
      if (!org || !/^[0-9a-f-]{36}$/.test(org) || !/^\d{4}-\d{2}-\d{2}$/.test(since ?? "") || Number.isNaN(ms))
        return NextResponse.json({ error: "org (id) and since (YYYY-MM-DD) go together" }, { status: 400 });
      return NextResponse.json(await runIngestion({ orgId: org, importSinceMs: ms }));
    }
    return NextResponse.json(await runIngestion());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 502 });
  }
}
export const GET = handle;
export const POST = handle;
