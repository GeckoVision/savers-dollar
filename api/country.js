// GET /api/country            every priced currency, ranked by what the dollar did against it
// GET /api/country?c=ars&y=1  one country: what 1,000 of local money became in digital dollars
const { endpoint } = require("../lib/serve");
const { country, countries } = require("../lib/answers");
module.exports = endpoint((data, q) => (q.c ? country(data, q.c, q.y) : countries(data, q.y)));
