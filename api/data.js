// GET /api/data: the whole dataset as JSON, marked `served: "live"`, `"hourly"` or `"snapshot"`.
const { load, send } = require("../lib/serve");
module.exports = async (req, res) => {
  const { served, data } = await load();
  send(res, 200, { served, ...data }, served);
};
