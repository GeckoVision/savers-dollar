// What every API file shares: where the dataset comes from, and how an answer is sent.
// Three sources, best first: a rebuild from CoinGecko when the host has a key ("live"); the file
// the hourly job last committed ("hourly"); the file shipped with this deploy ("snapshot").
// Never a made-up number.
const { build } = require("./dollar");
const { NotFound } = require("./answers");
const snapshot = require("../data/latest.json");

// The hourly job (.github/workflows/refresh.yml) commits a fresh data/latest.json to main. Reading
// it from there keeps the API current between deploys and needs no key.
const FRESH_URL = "https://raw.githubusercontent.com/GeckoVision/savers-dollar/main/data/latest.json";
const KEEP_MS = 5 * 60 * 1000;
let kept = null;

/** True when `data` is a whole dataset: never serve a partial file in place of the snapshot. */
function whole(data) {
  return Boolean(
    data && data.dataset === "savers-dollar" && Array.isArray(data.currencies) &&
      data.currencies.length >= snapshot.currencies.length && data.peg && !Number.isNaN(Date.parse(data.built_at)),
  );
}

async function refreshed(fetchImpl = fetch, now = Date.now()) {
  if (kept && now - kept.at < KEEP_MS) return kept.data;
  const res = await fetchImpl(FRESH_URL, { signal: AbortSignal.timeout(2500) });
  if (!res.ok) return null;
  const data = await res.json();
  // Only a file that is whole and newer than the one shipped with this deploy replaces it.
  if (!whole(data) || Date.parse(data.built_at) <= Date.parse(snapshot.built_at)) return null;
  kept = { at: now, data };
  return data;
}

async function load({ env = process.env, fetchImpl = fetch } = {}) {
  if (env.COINGECKO_PRO_API_KEY || env.COINGECKO_API_KEY) {
    try {
      const live = await build({ env, copycats: snapshot.copycats });
      if (whole(live)) return { served: "live", data: live };
    } catch {
      // fall through
    }
  }
  try {
    const data = await refreshed(fetchImpl);
    if (data) return { served: "hourly", data };
  } catch {
    // fall through to the snapshot
  }
  return { served: "snapshot", data: snapshot };
}

function send(res, status, body, served) {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", status === 200 ? `public, s-maxage=${served === "snapshot" ? 120 : 600}, stale-while-revalidate=86400` : "no-store");
  res.status(status).send(JSON.stringify(body, null, 2));
}

// Runs one answer function and wraps it with where the data came from and when.
function endpoint(work) {
  return async (req, res) => {
    const { served, data } = await load();
    try {
      const body = work(data, req.query || {});
      send(res, 200, { ...body, served, built_at: data.built_at }, served);
    } catch (err) {
      if (err instanceof NotFound) return send(res, 404, { error: err.message }, served);
      send(res, 500, { error: "The answer could not be worked out." }, served);
    }
  };
}

module.exports = { load, send, endpoint, whole, refreshed };
