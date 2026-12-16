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
    return NextResponse.json(await runIngestion());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "failed" }, { status: 502 });
  }
}
export const GET = handle;
export const POST = handle;
