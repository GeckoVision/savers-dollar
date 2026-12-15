// GET /api/ask?q=What did the dollar do in Argentina?
// A question in plain words. It is matched by keyword to the dataset; no language model writes
// the answer, so every sentence is a number from CoinGecko data and nothing else.
const { endpoint } = require("../lib/serve");
const { ask, PRICE, ONCHAIN } = require("../lib/answers");
module.exports = endpoint((data, q) => ({
  ...ask(data, String(q.q || "").slice(0, 300)),
  how: "Matched by keyword to the dataset. No language model writes these sentences.",
  attribution: `${PRICE}. ${ONCHAIN}.`,
}));
