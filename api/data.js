// GET /api/data: the dataset as JSON. With a CoinGecko key in the environment it is rebuilt
// from live data and cached for an hour; without one, or when CoinGecko cannot be reached, it
// is the snapshot in data/latest.json, marked `served: "snapshot"`. Never a made-up number.
const { build } = require("../lib/dollar");
const snapshot = require("../data/latest.json");

module.exports = async (req, res) => {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("content-type", "application/json; charset=utf-8");
  const hasKey = Boolean(process.env.COINGECKO_PRO_API_KEY || process.env.COINGECKO_API_KEY);
  if (hasKey) {
    try {
      const live = await build({ copycats: snapshot.copycats });
      if (live.currencies.length >= snapshot.currencies.length && live.peg) {
        res.setHeader("cache-control", "public, s-maxage=3600, stale-while-revalidate=86400");
        res.status(200).send(JSON.stringify({ served: "live", ...live }));
        return;
      }
    } catch {
      // fall through to the snapshot
    }
  }
  res.setHeader("cache-control", "public, s-maxage=600, stale-while-revalidate=86400");
  res.status(200).send(JSON.stringify({ served: "snapshot", ...snapshot }));
};
