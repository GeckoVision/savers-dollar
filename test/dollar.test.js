const test = require("node:test");
const assert = require("node:assert");
const { windowStats, sparkline, access } = require("../lib/dollar");

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 15);
const series = (days, f) => Array.from({ length: days + 1 }, (_, i) => [now - (days - i) * DAY, f(i)]);

test("a window reports the change, the worth of 1,000 and the deepest fall", () => {
  // 100 -> 120 -> 90 -> 110 over a year
  const s = series(365, (i) => (i < 100 ? 100 + i * 0.2 : i < 200 ? 120 - (i - 100) * 0.3 : 90 + (i - 200) * (20 / 165)));
  const w = windowStats(s, 1, now);
  assert.equal(w.start_price, 100);
  assert.equal(w.change_pct, 10);
  assert.equal(w.thousand_today, 1100);
  assert.equal(w.high, 120);
  assert.equal(w.worst_drop_pct, -25);
});

test("a window the history does not reach is not reported", () => {
  assert.equal(windowStats(series(365, () => 5), 3, now), null);
});

test("a falling dollar is shown as a loss, not hidden", () => {
  const w = windowStats(series(365, (i) => 100 - i * 0.02), 1, now);
  assert.ok(w.change_pct < 0);
  assert.ok(w.thousand_today < 1000);
});

test("the chart starts at 100 and ends on the last day", () => {
  const s = series(365, (i) => 50 + i);
  const pts = sparkline(s, 1, now);
  assert.equal(pts[0][1], 100);
  assert.equal(pts[pts.length - 1][0], "2026-12-15");
  assert.ok(pts.length <= 65);
});

test("the plan follows the environment, and no key means the public plan", () => {
  assert.equal(access({}).plan, "public");
  assert.deepEqual(access({}).years, [1]);
  assert.deepEqual(access({ COINGECKO_PRO_API_KEY: "x" }).years, [1, 3, 5]);
});

// The answers the API gives, checked against the saved dataset.
const data = require("../data/latest.json");
const answers = require("../lib/answers");
const mcp = require("../api/mcp");

test("a country answer carries the same numbers as the dataset", () => {
  const r = answers.country(data, "ars", 1);
  const w = data.currencies.find((c) => c.code === "ars").windows.find((x) => x.years === 1);
  assert.strictEqual(r.thousand_today, w.thousand_today);
  assert.strictEqual(r.change_pct, w.change_pct);
  assert.match(r.attribution, /CoinGecko/);
});

test("an unpriced country is refused, not guessed", () => {
  assert.throws(() => answers.country(data, "bob"), answers.NotFound);
  const r = answers.ask(data, "What about Bolivia?");
  assert.strictEqual(r.kind, "not_priced");
  assert.doesNotMatch(r.answer, /\d{3}/);
});

test("a plain question is routed to the right data", () => {
  assert.strictEqual(answers.ask(data, "What did the dollar do in Argentina?").kind, "country");
  assert.strictEqual(answers.ask(data, "Is USDC still a dollar?").kind, "dollar");
  assert.strictEqual(answers.ask(data, "Are there fake USDC tokens?").kind, "lookalikes");
  assert.strictEqual(answers.ask(data, "Where did the dollar gain the most?").kind, "countries");
  assert.strictEqual(answers.ask(data, "pesos").matched, false);
  assert.strictEqual(answers.ask(data, "what is the weather").matched, false);
});

test("a loss is said as a loss", () => {
  const r = answers.ask(data, "naira");
  assert.match(r.answer, /Local money did better/);
});

test("the tool server lists its tools and answers a call", async () => {
  const init = await mcp.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  assert.strictEqual(init.result.protocolVersion, "2025-06-18");
  const list = await mcp.handle({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.deepStrictEqual(list.result.tools.map((t) => t.name), ["ask", "country", "dollar", "lookalikes"]);
  const call = await mcp.handle({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "country", arguments: { code: "ars" } } });
  assert.strictEqual(JSON.parse(call.result.content[0].text).thousand_today, answers.country(data, "ars").thousand_today);
  const bad = await mcp.handle({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "country", arguments: { code: "bob" } } });
  assert.strictEqual(bad.result.isError, true);
  assert.strictEqual(await mcp.handle({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
});

test("the API prefers the hourly file, and refuses a partial or an older one", async () => {
  const { load } = require("../lib/serve");
  const snapshot = require("../data/latest.json");
  const later = new Date(Date.parse(snapshot.built_at) + 3600e3).toISOString();
  const serve = (body, ok = true) => async () => ({ ok, json: async () => body });
  const fresh = await load({ env: {}, fetchImpl: serve({ ...snapshot, built_at: later }) });
  assert.equal(fresh.served, "hourly");
  assert.equal(fresh.data.built_at, later);
  const { refreshed } = require("../lib/serve");
  const far = Date.now() + 3600e3; // past the in-memory keep, so each case is fetched again
  assert.equal(await refreshed(serve({ ...snapshot, built_at: later, currencies: [] }), far), null);
  assert.equal(await refreshed(serve({ ...snapshot }), far), null);
  assert.equal(await refreshed(serve({}, false), far), null);
  const down = await load({ env: {}, fetchImpl: async () => { throw new Error("offline"); } });
  assert.ok(["hourly", "snapshot"].includes(down.served));
});
