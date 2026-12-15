// Writes data/latest.json: the open data file, and what the page falls back to when CoinGecko
// cannot be reached. Run: node scripts/build.js   (optional: COINGECKO_PRO_API_KEY for 3 and 5 years)
const fs = require("node:fs");
const path = require("node:path");
const { build } = require("../lib/dollar");

(async () => {
  const root = path.join(__dirname, "..");
  const copyPath = path.join(root, "copycats", "copycats.json");
  const copycats = fs.existsSync(copyPath) ? JSON.parse(fs.readFileSync(copyPath, "utf8")) : null;
  // The public plan allows a few calls a minute, so the keyless build waits between calls.
  const keyless = !process.env.COINGECKO_PRO_API_KEY && !process.env.COINGECKO_API_KEY;
  const data = await build({ pauseMs: keyless ? 9000 : 400, copycats, retries: 4, retryWaitMs: 35000 });
  if (!data.currencies.length) throw new Error(`nothing could be read: ${JSON.stringify(data.errors)}`);
  fs.writeFileSync(path.join(root, "data", "latest.json"), JSON.stringify(data, null, 2) + "\n");
  for (const c of data.currencies) console.log(c.code, c.windows.map((w) => `${w.years}y ${w.change_pct}%`).join("  "));
  console.log("peg", data.peg && `${data.peg.low} to ${data.peg.high}`, "| solana", data.solana && data.solana.price_usd, "| errors", data.errors.length);
})().catch((e) => { console.error(e.message); process.exit(1); });
