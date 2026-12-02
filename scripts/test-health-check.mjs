import assert from "node:assert";
import http from "node:http";
import { checkDatabase } from "../lib/health-check.ts";

console.log("Running health check tests...");

// A stand-in database that answers with a chosen status
const serve = (status) =>
  new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end("[]");
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });

const up = await serve(200);
const healthy = await checkDatabase(`http://127.0.0.1:${up.address().port}`, "anon");
assert.strictEqual(healthy.ok, true, "a 200 answer is healthy");
assert.strictEqual(typeof healthy.latency_ms, "number");
up.close();

const failing = await serve(503);
const unhealthy = await checkDatabase(`http://127.0.0.1:${failing.address().port}`, "anon");
assert.strictEqual(unhealthy.ok, false, "a 503 answer is unhealthy");
assert.match(unhealthy.error, /HTTP 503/);
failing.close();

// Nothing listens on port 1: must be reported unhealthy, never assumed healthy
const down = await checkDatabase("http://127.0.0.1:1", "anon", 1000);
assert.strictEqual(down.ok, false, "an unreachable database is unhealthy");
assert.strictEqual(down.latency_ms, null);

console.log("All health check tests PASSED!");
