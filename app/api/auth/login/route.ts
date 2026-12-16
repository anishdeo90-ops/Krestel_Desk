import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { errorResponse, HttpError, readJson, text } from "@/lib/api";

// POST /api/auth/login {email, password} -> sets the session cookie
export async function POST(req: Request) {
  try {
    const b = await readJson(req);
    const email = text(b.email, "Email", { required: true, max: 200 })!;
    const password = text(b.password, "Password", { required: true, max: 200 })!;
    const db = await createClient();
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new HttpError(401, "Wrong email or password");
    const { data: me } = await db.from("profiles").select("is_active").eq("id", data.user.id).single();
    if (!me?.is_active) {
      await db.auth.signOut();
      throw new HttpError(403, "This account is disabled");
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
