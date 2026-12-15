// GET /api/lookalikes[?symbol=USDC]: tokens on Solana that trade under a real digital dollar's
// name without being it, and the address of the real one.
const { endpoint } = require("../lib/serve");
const { lookalikes } = require("../lib/answers");
module.exports = endpoint((data, q) => lookalikes(data, q.symbol));
