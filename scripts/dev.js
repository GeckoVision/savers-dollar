// A local server with no dependencies: node scripts/dev.js, then open http://localhost:4173
// It serves the page and runs the API files the same way the host does.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const types = { ".html": "text/html; charset=utf-8", ".json": "application/json; charset=utf-8", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png" };

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    res.status = (code) => { res.statusCode = code; return res; };
    res.send = (body) => res.end(body);
    const api = url.pathname.match(/^\/api\/([a-z]+)$/);
    if (api && fs.existsSync(path.join(root, "api", api[1] + ".js"))) {
      req.query = Object.fromEntries(url.searchParams);
      if (req.method === "POST") {
        let raw = "";
        for await (const chunk of req) raw += chunk;
        try { req.body = JSON.parse(raw); } catch { req.body = null; }
      }
      return require(path.join(root, "api", api[1] + ".js"))(req, res);
    }
    const page = url.pathname === "/" ? "index.html" : url.pathname === "/demo" ? "demo.html" : url.pathname;
    const file = path.normalize(path.join(root, page));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.status(404).end("Not found");
    res.setHeader("content-type", types[path.extname(file)] || "application/octet-stream");
    fs.createReadStream(file).pipe(res);
  })
  .listen(4173, () => console.log("The Saver's Dollar: http://localhost:4173"));
