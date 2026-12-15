// GET /api/card?c=ars[&y=1]: one country's number as an SVG picture a writer can embed with an
// <img> tag. It is drawn from the same dataset as the page, so the picture stays current.
const { load } = require("../lib/serve");
const fs = require("fs");
const path = require("path");

// CoinGecko's official logo, unchanged, placed inside the card (see brand/README.md).
const LOGO = fs.readFileSync(path.join(__dirname, "..", "brand", "coingecko-lockup-light.svg"), "utf8");
const LOGO_BOX = (LOGO.match(/viewBox="([^"]+)"/) || [])[1] || "0 0 1000 219";
const LOGO_BODY = LOGO.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const fmt = (n) => Number(n).toLocaleString("en-US");

function card(cur, years, builtAt) {
  const w = cur.windows.find((x) => x.years === years) || cur.windows[0];
  const up = w.change_pct >= 0;
  const color = up ? "#0b6b4f" : "#b4472e";
  const pts = cur.chart.years === w.years ? cur.chart.index_100 : [];
  let line = "";
  if (pts.length > 1) {
    const vals = pts.map((p) => p[1]);
    const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
    line = pts.map((p, i) => `${(80 + (i * 1040) / (pts.length - 1)).toFixed(1)},${(520 - ((p[1] - lo) / span) * 170).toFixed(1)}`).join(" ");
  }
  const period = w.years === 1 ? "a year ago" : `${w.years} years ago`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630" role="img" aria-label="${esc(`${cur.country}: 1,000 ${cur.unit} turned into digital dollars ${period} are worth ${fmt(w.thousand_today)} ${cur.unit} today. Price data provided by CoinGecko.`)}">
  <rect width="1200" height="630" fill="#fbfaf7"/>
  <text x="80" y="92" font-family="Georgia, 'Times New Roman', serif" font-size="30" fill="#5c6166">${esc(cur.country)} · the dollar's saver</text>
  <text x="80" y="176" font-family="Georgia, 'Times New Roman', serif" font-size="46" fill="#14171a">1,000 ${esc(cur.unit)} turned into digital dollars ${period}</text>
  <text x="80" y="238" font-family="Georgia, 'Times New Roman', serif" font-size="46" fill="#14171a">are worth <tspan font-weight="bold" fill="${color}">${fmt(w.thousand_today)} ${esc(cur.unit)}</tspan> today.</text>
  <text x="80" y="306" font-family="Helvetica, Arial, sans-serif" font-size="34" font-weight="bold" fill="${color}">${up ? "+" : "−"}${Math.abs(w.change_pct)}% in ${esc(cur.unit)}</text>
  ${line ? `<polyline points="${line}" fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>` : ""}
  <text x="80" y="582" font-family="Helvetica, Arial, sans-serif" font-size="22" fill="#5c6166">${esc(w.start_date)} to ${esc(w.end_date)} · past, not a promise</text>
  <text x="962" y="582" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="22" fill="#5c6166">Price data provided by</text>
  <svg x="974" y="558" width="146" height="32" viewBox="${LOGO_BOX}">${LOGO_BODY}</svg>
</svg>`;
}

module.exports = async (req, res) => {
  const code = String((req.query && req.query.c) || "").toLowerCase();
  const years = Number((req.query && req.query.y) || 1);
  const { data } = await load();
  const cur = data.currencies.find((c) => c.code === code);
  if (!cur) {
    res.status(404).setHeader("content-type", "text/plain; charset=utf-8");
    res.send(`No data for "${code}". Try one of: ${data.currencies.map((c) => c.code).join(", ")}`);
    return;
  }
  res.setHeader("content-type", "image/svg+xml; charset=utf-8");
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("cache-control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(card(cur, years, data.built_at));
};
