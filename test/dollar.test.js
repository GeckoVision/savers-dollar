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
