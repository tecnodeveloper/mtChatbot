/**
 * FR1 / FR5: system health, checked by the Next.js server itself.
 * The only dependency the analytics dashboard needs is the database, so health means
 * "Supabase answered a one-row query in time" — never a value that is assumed true.
 */

export interface DatabaseHealth {
  ok: boolean;
  latency_ms: number | null;
  error?: string;
}

export async function checkDatabase(
  supabaseUrl: string,
  anonKey: string,
  timeoutMs = 2500,
): Promise<DatabaseHealth> {
  const started = Date.now();
  try {
    // Anonymous one-row read: RLS returns an empty list, so this proves reachability without reading data
    const res = await fetch(`${supabaseUrl}/rest/v1/domains?select=id&limit=1`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const latency_ms = Date.now() - started;
    return res.ok
      ? { ok: true, latency_ms }
      : { ok: false, latency_ms, error: `Database returned HTTP ${res.status}` };
  } catch (err: any) {
    return {
      ok: false,
      latency_ms: null,
      error: err?.name === "TimeoutError" ? `No response within ${timeoutMs} ms` : "Database unreachable",
    };
  }
}
