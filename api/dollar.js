// GET /api/dollar: did USDC hold its price in US dollars, and what it trades at on Solana.
const { endpoint } = require("../lib/serve");
const { dollar } = require("../lib/answers");
module.exports = endpoint((data) => dollar(data));
