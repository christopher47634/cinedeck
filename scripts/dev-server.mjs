// Local stand-in for Vercel: static public/ with clean URLs + the api/ handlers.
//   PORT=4317 node scripts/dev-server.mjs      (GEMINI_API_KEY from the environment, if set)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const pub = path.join(root, "public");
const port = Number(process.env.PORT || 4317);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png" };

function shim(res) {
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); return res; };
  return res;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith("/api/")) {
    const name = url.pathname.slice(5).replace(/[^a-z-]/g, "");
    const file = path.join(root, "api", `${name}.js`);
    if (!fs.existsSync(file)) { res.statusCode = 404; res.end("no such api"); return; }
    let body = "";
    for await (const c of req) body += c;
    try { req.body = body ? JSON.parse(body) : {}; } catch { req.body = body; }
    const mod = await import(file);
    await mod.default(req, shim(res));
    return;
  }
  let p = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
  if (p.endsWith("/")) p += "index.html";
  let f = path.join(pub, p);
  if (!f.startsWith(pub)) { res.statusCode = 403; res.end(); return; }
  if (!fs.existsSync(f) && fs.existsSync(f + ".html")) f += ".html";
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.statusCode = 404; res.end("not found"); return; }
  res.setHeader("Content-Type", types[path.extname(f)] || "application/octet-stream");
  fs.createReadStream(f).pipe(res);
}).listen(port, "127.0.0.1", () => console.log(`cinedeck dev on http://127.0.0.1:${port}`));
