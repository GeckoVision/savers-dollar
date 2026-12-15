// Every answer the API gives is worked out here, from the dataset that lib/dollar.js builds.
// These are pure functions: dataset in, plain object out. No network, no language model.

const PRICE = "Price data provided by CoinGecko";
const ONCHAIN = "On-chain data provided by GeckoTerminal";
const PAST = "Past, not a promise.";

const fmt = (n, d = 0) => Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const signed = (p) => (p >= 0 ? "+" : "−") + Math.abs(p).toFixed(1) + "%";
const plain = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

class NotFound extends Error {}

function yearsOf(data, years) {
  const y = Number(years) || 1;
  if (!data.windows_years.includes(y)) throw new NotFound(`No ${y}-year window in this dataset. Available: ${data.windows_years.join(", ")}.`);
  return y;
}

function country(data, code, years) {
  const y = yearsOf(data, years);
  const c = data.currencies.find((x) => x.code === plain(code));
  if (!c) {
    const np = data.not_priced.find((x) => x.code === plain(code));
    if (np) throw new NotFound(`${np.country} (${np.code}) is not priced: ${np.reason} This API does not guess.`);
    throw new NotFound(`No data for "${code}". Try one of: ${data.currencies.map((x) => x.code).join(", ")}.`);
  }
  const w = c.windows.find((x) => x.years === y);
  if (!w) throw new NotFound(`${c.country} has no ${y}-year window in this dataset.`);
  return {
    country: c.country, code: c.code, unit: c.unit, years: y,
    change_pct: w.change_pct, thousand_today: w.thousand_today,
    start_date: w.start_date, end_date: w.end_date, start_price: w.start_price, end_price: w.end_price,
    price_now: c.price_now, low: w.low, high: w.high, worst_drop_pct: w.worst_drop_pct,
    card: `/api/card?c=${c.code}&y=${y}`,
    sources: c._sources, attribution: PRICE,
  };
}

function countries(data, years) {
  const y = yearsOf(data, years);
  const rows = data.currencies
    .map((c) => ({ c, w: c.windows.find((x) => x.years === y) }))
    .filter((r) => r.w)
    .sort((a, b) => b.w.change_pct - a.w.change_pct)
    .map(({ c, w }) => ({ country: c.country, code: c.code, unit: c.unit, change_pct: w.change_pct, thousand_today: w.thousand_today }));
  return { years: y, countries: rows, not_priced: data.not_priced, attribution: PRICE };
}

function dollar(data) {
  return { usdc_in_us_dollars: data.peg, usdc_on_solana: data.solana, attribution: `${PRICE}. ${ONCHAIN}.` };
}

function lookalikes(data, symbol) {
  const cc = data.copycats;
  if (!cc || !cc.symbols) throw new NotFound("The look-alike count is not in this dataset.");
  const shape = (s) => ({
    symbol: s.symbol, real: s.real, look_alikes_found: s.copies_count,
    in_pools_reporting_over_1000_usd: s.copies_with_reported_pool_value_over_1000_usd,
    at_least: Boolean(s.search_page_limit_reached),
    largest: (s.top_copies || []).slice(0, 3).map((t) => ({ mint: t.mint, name: t.name, reported_pool_value_usd: t.reported_pool_value_usd, pool_created_at: t.pool_created_at })),
    sources: s._sources,
  });
  let list = cc.symbols;
  if (symbol) {
    list = cc.symbols.filter((s) => s.symbol.toLowerCase() === plain(symbol));
    if (!list.length) throw new NotFound(`No look-alike count for "${symbol}". Try one of: ${cc.symbols.map((s) => s.symbol).join(", ")}.`);
  }
  const counted = list.filter((s) => s.copies_count !== null);
  return {
    network: cc.network, counted_at: cc.built_at,
    total_found: counted.reduce((n, s) => n + s.copies_count, 0),
    total_is_a_floor: counted.some((s) => s.search_page_limit_reached),
    symbols: list.map(shape),
    caution: "A pool prices a look-alike at its own made-up price, so reported pool value is not money anyone can take out.",
    method: cc.method, attribution: ONCHAIN,
  };
}

// Words a person may use for each currency. "peso" alone is three countries, so it is handled apart.
const WORDS = {
  ars: ["argentina", "argentine", "argentinian", "peso argentino", "ars"],
  try: ["turkey", "turkiye", "turkish", "lira", "liras"],
  ngn: ["nigeria", "nigerian", "naira", "ngn"],
  brl: ["brazil", "brasil", "brazilian", "real", "reais", "brl"],
  mxn: ["mexico", "mexican", "peso mexicano", "mxn"],
  clp: ["chile", "chilean", "peso chileno", "clp"],
  eur: ["euro", "euros", "europe", "eurozone", "euro area", "eur"],
  gbp: ["uk", "britain", "british", "united kingdom", "england", "pound", "pounds", "sterling", "gbp"],
  bob: ["bolivia", "bolivian", "boliviano", "bolivianos", "bob"],
  pyg: ["paraguay", "paraguayan", "guarani", "guaranies", "pyg"],
};
const SYMBOLS = ["usdc", "usdt", "pyusd", "usds", "usdg"];
const has = (q, word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(q);

const EXAMPLES = [
  "What did the dollar do in Argentina?",
  "Is USDC still a dollar?",
  "Are there fake USDC tokens on Solana?",
  "Where did the dollar gain the most?",
];

function sentence(r) {
  const period = r.years === 1 ? "a year ago" : `${r.years} years ago`;
  let s = `In ${r.country}, 1,000 ${r.unit} turned into digital dollars ${period} (${r.start_date}) are worth ${fmt(r.thousand_today)} ${r.unit} today (${r.end_date}): ${signed(r.change_pct)}.`;
  s += r.change_pct < 0 ? ` Local money did better than the dollar in this period.` : ` On the way, the deepest fall was ${signed(r.worst_drop_pct)}.`;
  return s;
}

// A question in plain words, matched by keyword to one of the four datasets. It answers only
// what the data holds, and says so when it does not.
function ask(data, question) {
  const q = plain(question).replace(/[?!.,;:"'()]/g, " ").replace(/\s+/g, " ").trim();
  const out = (kind, answer, endpoint, payload) => ({ question: String(question || ""), matched: kind !== "none", kind, answer, endpoint, data: payload });
  if (!q) return out("none", "Ask about a country, about USDC's price, or about look-alike tokens.", null, { examples: EXAMPLES });

  const ym = q.match(/(\d+)\s*-?\s*years?/);
  let years = ym ? Number(ym[1]) : 1;
  let yearNote = "";
  if (!data.windows_years.includes(years)) { yearNote = ` This dataset holds ${data.windows_years.join(", ")}-year history, so this is the 1-year number.`; years = 1; }

  if (/fake|look ?-?alike|copy|copies|copycat|scam|counterfeit|imitat|impost|real one|which address|right address|mint/.test(q)) {
    const sym = SYMBOLS.find((s) => has(q, s));
    const r = lookalikes(data, sym);
    const least = r.total_is_a_floor ? "At least " : "";
    let a;
    if (sym) {
      const s = r.symbols[0];
      a = `${least}${fmt(s.look_alikes_found)} tokens on Solana trade as "${s.symbol}" without being it. The real one is ${s.real.mint}. Check the address, not the name.`;
    } else {
      a = `${least}${fmt(r.total_found)} tokens on Solana trade under the exact name of a real digital dollar (${r.symbols.map((s) => s.symbol).join(", ")}) without being it. A wallet that shows only the name cannot tell them apart; the address can.`;
    }
    return out("lookalikes", a, `/api/lookalikes${sym ? "?symbol=" + sym.toUpperCase() : ""}`, r);
  }

  const found = Object.keys(WORDS).filter((code) => WORDS[code].some((w) => has(q, w)));
  const priced = found.filter((code) => data.currencies.some((c) => c.code === code));
  const unpriced = found.filter((code) => data.not_priced.some((c) => c.code === code));

  if (!found.length && /peg|depeg|still a dollar|really a dollar|worth a dollar|safe|stable|hold its|held its|price of usdc|usdc price|usdc worth|on solana/.test(q)) {
    const r = dollar(data), p = r.usdc_in_us_dollars, s = r.usdc_on_solana;
    let a = p ? `In the last ${p.days} days one USDC traded between $${fmt(p.low, 4)} and $${fmt(p.high, 4)}, and closed more than half a cent away from $1 on ${p.days_more_than_half_cent_from_1} days.` : "USDC's price history could not be read.";
    if (s) a += ` On Solana it trades at $${fmt(s.price_usd, 4)} now.`;
    return out("dollar", `${a} ${PAST}`, "/api/dollar", r);
  }

  if (priced.length) {
    const rows = priced.slice(0, 3).map((code) => country(data, code, years));
    let a = rows.map(sentence).join(" ");
    if (unpriced.length) a += ` ${unpriced.map((code) => data.not_priced.find((c) => c.code === code).country).join(" and ")}: not priced by CoinGecko, so no number.`;
    return out("country", `${a} ${PAST}${yearNote}`, `/api/country?c=${rows[0].code}&y=${years}`, rows.length === 1 ? rows[0] : rows);
  }
  if (unpriced.length) {
    const names = unpriced.map((code) => data.not_priced.find((c) => c.code === code).country).join(" and ");
    return out("not_priced", `There is no number for ${names}. CoinGecko does not price digital dollars in that currency yet, and this API does not guess.`, "/api/country", { not_priced: data.not_priced });
  }
  if (has(q, "peso") || has(q, "pesos")) {
    return out("none", "Three countries here use pesos: Argentina, Mexico and Chile. Name the country.", "/api/country", { examples: ["What did the dollar do in Argentina?", "Pesos in Mexico", "Chile, 1 year"] });
  }

  if (/best|worst|most|least|rank|top|which countr|where|compare|every|all countr|list|countries|strongest|weakest|lost|gain/.test(q)) {
    const r = countries(data, years), rows = r.countries, top = rows[0], last = rows[rows.length - 1];
    let a = `Over ${years === 1 ? "one year" : years + " years"}, the dollar gained most in ${top.country} (${signed(top.change_pct)} in ${top.unit})`;
    a += last.change_pct < 0 ? ` and lost in ${last.country} (${signed(last.change_pct)} in ${last.unit}).` : `, and least in ${last.country} (${signed(last.change_pct)}).`;
    a += ` ${rows.length} currencies are priced.`;
    return out("countries", `${a} ${PAST}${yearNote}`, `/api/country?y=${years}`, r);
  }

  return out("none", "This API answers three things: what local money kept against digital dollars in a country, whether USDC held its price, and how many look-alike dollars trade on Solana. Try one of the examples.", null, { examples: EXAMPLES });
}

module.exports = { country, countries, dollar, lookalikes, ask, NotFound, PRICE, ONCHAIN, EXAMPLES };
