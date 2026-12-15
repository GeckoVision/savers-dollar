// The Dollar's Saver: every number on the page is worked out here, from CoinGecko data only.
// One module, used by the snapshot script (scripts/build.js) and the live API (api/data.js),
// so the file in the repo and the page can never disagree about how a number is made.

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const DAY = 86_400_000;

// Local money a saver holds, and other strong money for contrast. `unit` is the plain plural.
const CURRENCIES = [
  { code: "ars", country: "Argentina", unit: "pesos", group: "local" },
  { code: "try", country: "Turkey", unit: "lira", group: "local" },
  { code: "ngn", country: "Nigeria", unit: "naira", group: "local" },
  { code: "brl", country: "Brazil", unit: "reais", group: "local" },
  { code: "mxn", country: "Mexico", unit: "pesos", group: "local" },
  { code: "clp", country: "Chile", unit: "pesos", group: "local" },
  { code: "eur", country: "Euro area", unit: "euros", group: "strong" },
  { code: "gbp", country: "United Kingdom", unit: "pounds", group: "strong" },
];

// CoinGecko's vs_currencies list has no boliviano (bob) or guaraní (pyg) on 15 Dec 2026.
const NOT_PRICED = [
  { code: "bob", country: "Bolivia" },
  { code: "pyg", country: "Paraguay" },
];

/** Which CoinGecko plan the environment gives. The key is read here and never returned. */
function access(env = process.env) {
  if (env.COINGECKO_PRO_API_KEY) return { base: "https://pro-api.coingecko.com/api/v3", headers: { "x-cg-pro-api-key": env.COINGECKO_PRO_API_KEY }, plan: "paid", years: [1, 3, 5] };
  if (env.COINGECKO_API_KEY) return { base: "https://api.coingecko.com/api/v3", headers: { "x-cg-demo-api-key": env.COINGECKO_API_KEY }, plan: "demo", years: [1] };
  return { base: "https://api.coingecko.com/api/v3", headers: {}, plan: "public", years: [1] };
}

// The public plan answers 429 after a few calls a minute. `retry` (snapshot script only) waits and
// asks again; the live API never waits, it serves the last snapshot instead.
let retry = { times: 0, waitMs: 0 };
async function getJson(url, headers = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "savers-dollar", ...headers } });
    if (res.ok) return res.json();
    if (res.status === 429 && attempt < retry.times) {
      await new Promise((r) => setTimeout(r, retry.waitMs));
      continue;
    }
    throw new Error(`CoinGecko answered ${res.status} for ${new URL(url).pathname}`);
  }
}

const round = (n, d = 2) => (Number.isFinite(n) ? Number(n.toFixed(d)) : null);
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * One window of a daily price series ([ms, price of 1 USDC in local money]).
 * `worst_drop_pct` is the deepest fall from a high inside the window: what a saver who turned
 * local money into dollars at the worst day would have seen, in local money.
 */
function windowStats(prices, years, now) {
  const from = now - years * 365 * DAY;
  const slice = prices.filter(([t]) => t >= from - DAY);
  // The series must reach back to the start of the window, or the window is not reported.
  if (slice.length < 2 || slice[0][0] > from + 7 * DAY) return null;
  const start = slice[0][1];
  const end = slice[slice.length - 1][1];
  let low = Infinity, high = -Infinity, peak = -Infinity, worst = 0;
  for (const [, p] of slice) {
    if (p < low) low = p;
    if (p > high) high = p;
    if (p > peak) peak = p;
    const drop = (p - peak) / peak;
    if (drop < worst) worst = drop;
  }
  return {
    years,
    start_date: isoDay(slice[0][0]),
    end_date: isoDay(slice[slice.length - 1][0]),
    start_price: round(start, 4),
    end_price: round(end, 4),
    change_pct: round((end / start - 1) * 100, 1),
    // 1,000 of local money turned into dollars at the start, in local money today.
    thousand_today: round((1000 * end) / start, 0),
    low: round(low, 4),
    high: round(high, 4),
    worst_drop_pct: round(worst * 100, 1),
  };
}

/** About 60 points for the chart, indexed so the first is 100. */
function sparkline(prices, years, now) {
  const from = now - years * 365 * DAY;
  const slice = prices.filter(([t]) => t >= from - DAY);
  if (slice.length < 2) return [];
  const step = Math.max(1, Math.floor(slice.length / 60));
  const base = slice[0][1];
  const out = [];
  for (let i = 0; i < slice.length; i += step) out.push([isoDay(slice[i][0]), round((slice[i][1] / base) * 100, 2)]);
  const last = slice[slice.length - 1];
  if (out[out.length - 1][0] !== isoDay(last[0])) out.push([isoDay(last[0]), round((last[1] / base) * 100, 2)]);
  return out;
}

async function currencyRecord(cur, acc, now, pause) {
  const days = Math.max(...acc.years) * 365;
  const url = `${acc.base}/coins/usd-coin/market_chart?vs_currency=${cur.code}&days=${days}&interval=daily`;
  const read_at = new Date().toISOString();
  const data = await getJson(url, acc.headers);
  await pause();
  const prices = (data.prices || []).filter(([, p]) => Number.isFinite(p) && p > 0);
  const windows = acc.years.map((y) => windowStats(prices, y, now)).filter(Boolean);
  if (!windows.length) throw new Error(`no usable history for ${cur.code}`);
  const longest = windows[windows.length - 1];
  return {
    ...cur,
    price_now: round(prices[prices.length - 1][1], 4),
    windows,
    chart: { years: longest.years, index_100: sparkline(prices, longest.years, now) },
    _sources: [{ what: "daily price of 1 USDC in this currency", url: url.replace(acc.base, "https://api.coingecko.com/api/v3"), read_at }],
  };
}

/** Did the digital dollar stay a dollar? Daily USDC price in US dollars over the last year. */
async function pegRecord(acc, pause) {
  const url = `${acc.base}/coins/usd-coin/market_chart?vs_currency=usd&days=365&interval=daily`;
  const read_at = new Date().toISOString();
  const data = await getJson(url, acc.headers);
  await pause();
  const prices = (data.prices || []).map(([, p]) => p).filter((p) => Number.isFinite(p) && p > 0);
  if (prices.length < 2) throw new Error("no USDC price history");
  const outside = prices.filter((p) => Math.abs(p - 1) > 0.005).length;
  return {
    days: prices.length,
    price_now: round(prices[prices.length - 1], 4),
    low: round(Math.min(...prices), 4),
    high: round(Math.max(...prices), 4),
    days_more_than_half_cent_from_1: outside,
    _sources: [{ what: "daily USDC price in US dollars, 365 days", url: url.replace(acc.base, "https://api.coingecko.com/api/v3"), read_at }],
  };
}

/** USDC as it trades on Solana: CoinGecko's onchain data (GeckoTerminal) for the real mint. */
async function solanaRecord(pause) {
  const url = `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${USDC_MINT}`;
  const read_at = new Date().toISOString();
  const data = await getJson(url);
  await pause();
  const a = (data.data && data.data.attributes) || {};
  const num = (v) => (v === null || v === undefined || v === "" ? null : Number(v));
  return {
    mint: USDC_MINT,
    name: a.name ?? null,
    coingecko_id: a.coingecko_coin_id ?? null,
    price_usd: round(num(a.price_usd), 4),
    volume_24h_usd: round(num(a.volume_usd && a.volume_usd.h24), 0),
    _sources: [{ what: "USDC on Solana, onchain price and 24 hour volume", url, read_at }],
  };
}

/**
 * Build the whole dataset. A part that fails is reported in `errors` and left out: the page
 * shows "could not be read", never a guess.
 */
async function build({ env = process.env, pauseMs = 0, copycats = null, retries = 0, retryWaitMs = 0 } = {}) {
  retry = { times: retries, waitMs: retryWaitMs };
  const acc = access(env);
  const now = Date.now();
  const pause = () => new Promise((r) => setTimeout(r, pauseMs));
  const errors = [];
  const currencies = [];
  for (const cur of CURRENCIES) {
    try {
      currencies.push(await currencyRecord(cur, acc, now, pause));
    } catch (e) {
      errors.push({ part: `currency ${cur.code}`, message: String(e.message || e) });
    }
  }
  let peg = null, solana = null;
  try { peg = await pegRecord(acc, pause); } catch (e) { errors.push({ part: "peg", message: String(e.message || e) }); }
  try { solana = await solanaRecord(pause); } catch (e) { errors.push({ part: "solana", message: String(e.message || e) }); }
  return {
    dataset: "savers-dollar",
    built_at: new Date(now).toISOString(),
    coingecko_plan: acc.plan,
    windows_years: acc.years,
    attribution: "Price data provided by CoinGecko. Onchain data provided by GeckoTerminal.",
    notes: [
      "Prices are market prices of USDC in each currency as CoinGecko reports them. Where a country has an official and a parallel exchange rate, this is neither by decree: it is what CoinGecko's sources traded at.",
      "A change in local money is not purchasing power: local prices also rose, and this file does not measure inflation.",
      "The past is not a promise. In some windows the dollar lost against local money, and the file shows those too.",
    ],
    currencies,
    not_priced: NOT_PRICED.map((c) => ({ ...c, reason: "CoinGecko's vs_currencies list does not include this currency." })),
    peg,
    solana,
    copycats,
    errors,
  };
}

module.exports = { build, access, windowStats, sparkline, CURRENCIES, NOT_PRICED, USDC_MINT };
