// What every API file shares: where the dataset comes from, and how an answer is sent.
// With a CoinGecko key in the environment the dataset is rebuilt from live data; without one, or
// when CoinGecko cannot be reached, it is the snapshot in data/latest.json. Never a made-up number.
const { build } = require("./dollar");
const { NotFound } = require("./answers");
const snapshot = require("../data/latest.json");

async function load() {
  if (process.env.COINGECKO_PRO_API_KEY || process.env.COINGECKO_API_KEY) {
    try {
      const live = await build({ copycats: snapshot.copycats });
      if (live.currencies.length >= snapshot.currencies.length && live.peg) return { served: "live", data: live };
    } catch {
      // fall through to the snapshot
    }
  }
  return { served: "snapshot", data: snapshot };
}

function send(res, status, body, served) {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", status === 200 ? `public, s-maxage=${served === "live" ? 3600 : 600}, stale-while-revalidate=86400` : "no-store");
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

module.exports = { load, send, endpoint };
