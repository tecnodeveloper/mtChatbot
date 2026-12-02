import assert from "node:assert";
import { fetchAllRows, fetchAllRowsForIds } from "../lib/supabase-rest.ts";

console.log("Running Supabase pagination tests...");

// A stand-in PostgREST that caps every response at `cap` rows, like max_rows = 1000
const makeServer = (table, { cap = 1000, failAtOffset = null } = {}) => {
  const calls = [];
  const fetchImpl = async (url) => {
    const u = new URL(url);
    calls.push(u.search);
    const offset = Number(u.searchParams.get("offset") || 0);
    const limit = Math.min(Number(u.searchParams.get("limit") || cap), cap);
    if (failAtOffset !== null && offset >= failAtOffset) {
      return new Response(JSON.stringify({ message: "simulated failure" }), { status: 500 });
    }
    let rows = table;
    const inFilter = [...u.searchParams.entries()].find(([, v]) => v.startsWith("in.("));
    if (inFilter) {
      const allowed = new Set(inFilter[1].slice(4, -1).split(","));
      rows = rows.filter((r) => allowed.has(r[inFilter[0]]));
    }
    const page = rows.slice(offset, offset + limit);
    const end = page.length ? offset + page.length - 1 : offset;
    return new Response(JSON.stringify(page), {
      status: 200,
      headers: { "Content-Range": `${offset}-${end}/${rows.length}` },
    });
  };
  return { fetchImpl, calls };
};

const table = Array.from({ length: 2500 }, (_, i) => ({ id: `row-${i + 1}`, chat_id: `chat-${i % 250}` }));

// 2,500 rows behind a 1,000-row cap: all returned, none missing, none duplicated
const s1 = makeServer(table);
const all = await fetchAllRows("http://db/rest/v1/feedback?select=*", {}, 1000, s1.fetchImpl);
assert.strictEqual(all.ok, true);
assert.strictEqual(all.rows.length, 2500, "every row returned");
assert.strictEqual(new Set(all.rows.map((r) => r.id)).size, 2500, "no duplicates");
assert.deepStrictEqual(all.rows.map((r) => r.id), table.map((r) => r.id), "same rows, same order");
assert.strictEqual(s1.calls.length, 3, "three pages of 1,000 / 1,000 / 500");

// A server cap smaller than the page size must not end the loop early
const s2 = makeServer(table, { cap: 300 });
const capped = await fetchAllRows("http://db/rest/v1/feedback?select=*", {}, 1000, s2.fetchImpl);
assert.strictEqual(capped.rows.length, 2500, "a 300-row server cap still yields every row");

// A failure on a later page is reported, never returned as partial data
const s3 = makeServer(table, { failAtOffset: 1000 });
const failed = await fetchAllRows("http://db/rest/v1/feedback?select=*", {}, 1000, s3.fetchImpl);
assert.strictEqual(failed.ok, false);
assert.strictEqual(failed.rows.length, 0, "no partial rows on failure");
assert.match(failed.error, /simulated failure/);

// Exactly 1,000 rows: stops after the database says there are no more
const s4 = makeServer(table.slice(0, 1000));
const exact = await fetchAllRows("http://db/rest/v1/feedback?select=*", {}, 1000, s4.fetchImpl);
assert.strictEqual(exact.rows.length, 1000);

// Scoped by id in chunks: 250 chats -> 3 chunks, only matching rows, none missing
const s5 = makeServer(table);
const ids = Array.from({ length: 250 }, (_, i) => `chat-${i}`);
const scoped = await fetchAllRowsForIds("http://db/rest/v1/domains?select=*", "chat_id", ids.slice(0, 210), {}, 100, s5.fetchImpl);
assert.strictEqual(scoped.ok, true);
assert.strictEqual(scoped.rows.length, 210 * 10, "10 rows for each of the 210 requested chats");
assert.ok(scoped.rows.every((r) => Number(r.chat_id.split("-")[1]) < 210), "no other chat's rows");
const none = await fetchAllRowsForIds("http://db/rest/v1/domains?select=*", "chat_id", [], {}, 100, s5.fetchImpl);
assert.deepStrictEqual(none.rows, [], "no chats, no request needed");

console.log("All Supabase pagination tests PASSED!");
