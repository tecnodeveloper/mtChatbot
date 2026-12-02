/**
 * FR14: Supabase's REST API returns at most `max_rows` rows per request (1,000 in
 * supabase/config.toml). Analytics must read every row, so these helpers page through results
 * until the exact row count reported by the database has been received.
 */

export const PAGE_SIZE = 1000;

export interface RowsResult {
  ok: boolean;
  rows: any[];
  status: number;
  error?: string;
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Every row matching `url` (a PostgREST query with an `order` that ends in a unique column). */
export async function fetchAllRows(
  url: string,
  headers: Record<string, string>,
  pageSize = PAGE_SIZE,
  fetchImpl: FetchLike = fetch,
): Promise<RowsResult> {
  const rows: any[] = [];
  const sep = url.includes("?") ? "&" : "?";
  let total: number | null = null;
  let status = 200;

  for (let offset = 0; total === null || offset < total; ) {
    let res: Response;
    try {
      res = await fetchImpl(`${url}${sep}limit=${pageSize}&offset=${offset}`, {
        headers: { ...headers, Prefer: "count=exact" },
        cache: "no-store",
      });
    } catch (err: any) {
      return { ok: false, rows: [], status: 0, error: err?.message || "Network error" };
    }
    status = res.status;
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return { ok: false, rows: [], status, error: body?.message || `HTTP ${res.status}` };
    }

    const page: any[] = await res.json();
    // "Content-Range: 0-999/2532" — the total tells us when every row has arrived
    const range = res.headers.get("content-range");
    const reported = range ? Number(range.split("/")[1]) : NaN;
    if (Number.isFinite(reported)) total = reported;

    rows.push(...page);
    // Advance by what the server actually returned, so a smaller server-side cap cannot skip rows
    offset += page.length;
    if (page.length === 0 || total === null) break;
  }

  // A row inserted between two page requests can shift into the next page; keep each id once
  const seen = new Set<unknown>();
  const unique = rows.filter((r) => {
    if (r?.id === undefined) return true;
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
  return { ok: true, rows: unique, status };
}

/** Every row whose `column` is one of `ids`, queried in chunks to keep URLs short. */
export async function fetchAllRowsForIds(
  baseUrl: string,
  column: string,
  ids: string[],
  headers: Record<string, string>,
  chunkSize = 100,
  fetchImpl: FetchLike = fetch,
): Promise<RowsResult> {
  const rows: any[] = [];
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const sep = baseUrl.includes("?") ? "&" : "?";
    const result = await fetchAllRows(`${baseUrl}${sep}${column}=in.(${chunk.join(",")})`, headers, PAGE_SIZE, fetchImpl);
    if (!result.ok) return result;
    rows.push(...result.rows);
  }
  return { ok: true, rows, status: 200 };
}
