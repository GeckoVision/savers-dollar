// POST /api/mcp: the same answers as tools an AI assistant can call (Model Context Protocol,
// JSON-RPC over HTTP, no session, no key). Each call is one request and one JSON reply.
const { load } = require("../lib/serve");
const { ask, country, countries, dollar, lookalikes, NotFound, PRICE, ONCHAIN } = require("../lib/answers");

const TOOLS = [
  {
    name: "ask",
    description: "Answer a plain-language question about what local money kept against digital dollars (USDC) in a country, whether USDC held its price, or look-alike dollar tokens on Solana. Matched by keyword to CoinGecko data; it never guesses.",
    inputSchema: { type: "object", properties: { question: { type: "string", description: "For example: What did the dollar do in Argentina?" } }, required: ["question"] },
    run: (data, a) => ask(data, String(a.question || "").slice(0, 300)),
  },
  {
    name: "country",
    description: "What 1,000 of a country's money became after being turned into USDC. Omit `code` for every priced currency, ranked. Codes: ars, try, ngn, brl, mxn, clp, eur, gbp.",
    inputSchema: { type: "object", properties: { code: { type: "string", description: "Currency code, for example ars" }, years: { type: "number", description: "Window in years. 1 without a paid CoinGecko plan." } } },
    run: (data, a) => (a.code ? country(data, a.code, a.years) : countries(data, a.years)),
  },
  {
    name: "dollar",
    description: "Whether USDC held its price in US dollars over the last year, and what it trades at on Solana now.",
    inputSchema: { type: "object", properties: {} },
    run: (data) => dollar(data),
  },
  {
    name: "lookalikes",
    description: "Tokens on Solana that trade under a real digital dollar's name without being it, with the address of the real one. Symbols: USDC, USDT, PYUSD, USDS, USDG.",
    inputSchema: { type: "object", properties: { symbol: { type: "string", description: "Optional. For example USDC" } } },
    run: (data, a) => lookalikes(data, a.symbol),
  },
];

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

async function handle(msg) {
  const reply = (result) => ({ jsonrpc: "2.0", id: msg.id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id: msg.id === undefined ? null : msg.id, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(-32600, "Not a JSON-RPC 2.0 request.");
  if (msg.id === undefined) return null; // a notification: nothing to answer
  if (msg.method === "initialize") {
    const asked = msg.params && msg.params.protocolVersion;
    return reply({
      protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
      capabilities: { tools: {} },
      serverInfo: { name: "savers-dollar", title: "The Saver's Dollar", version: "1.0.0" },
      instructions: `Numbers about local money against digital dollars. ${PRICE}. ${ONCHAIN}. Past prices, not a promise; quote the dates.`,
    });
  }
  if (msg.method === "ping") return reply({});
  if (msg.method === "tools/list") return reply({ tools: TOOLS.map(({ run, ...t }) => t) });
  if (msg.method === "tools/call") {
    const p = msg.params || {};
    const tool = TOOLS.find((t) => t.name === p.name);
    if (!tool) return fail(-32602, `Unknown tool: ${p.name}`);
    const { served, data } = await load();
    try {
      const body = { ...tool.run(data, p.arguments || {}), served, built_at: data.built_at };
      return reply({ content: [{ type: "text", text: JSON.stringify(body, null, 2) }], isError: false });
    } catch (err) {
      const text = err instanceof NotFound ? err.message : "The answer could not be worked out.";
      return reply({ content: [{ type: "text", text }], isError: true });
    }
  }
  return fail(-32601, `Method not found: ${msg.method}`);
}

module.exports = async (req, res) => {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "content-type, accept, mcp-protocol-version, mcp-session-id");
  res.setHeader("access-control-allow-methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).send("");
  res.setHeader("content-type", "application/json; charset=utf-8");
  if (req.method !== "POST") {
    res.setHeader("allow", "POST, OPTIONS");
    return res.status(405).send(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Send JSON-RPC with POST. This server keeps no stream open." } }));
  }
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body) return res.status(400).send(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "The body is not JSON." } }));
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handle))).filter(Boolean);
    return out.length ? res.status(200).send(JSON.stringify(out)) : res.status(202).send("");
  }
  const out = await handle(body);
  return out ? res.status(200).send(JSON.stringify(out)) : res.status(202).send("");
};
module.exports.handle = handle;
module.exports.TOOLS = TOOLS;
