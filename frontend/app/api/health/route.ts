import { NextResponse } from "next/server";
import { checkDatabase } from "@/lib/health-check";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  const database =
    supabaseUrl && anonKey
      ? await checkDatabase(supabaseUrl, anonKey)
      : { ok: false, latency_ms: null, error: "Supabase is not configured" };

  const healthy = database.ok;
  return NextResponse.json(
    {
      status: healthy ? "healthy" : "unhealthy",
      database,
      timestamp: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  );
}
