// Test helper: serves this folder's app on 127.0.0.1:8765 with the real worker code behind it, using small
// in-memory stand-ins for Cloudflare's storage, so backups can be checked without touching the live server.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
const ROOT = process.cwd(), PORT = 8765, STORE = "http://127.0.0.1:" + PORT;
const src = fs.readFileSync(path.join(ROOT, "worker/src/index.js"), "utf8")
  .replace('import { DurableObject } from "cloudflare:workers";', "class DurableObject { constructor(ctx, env){ this.ctx = ctx; this.env = env; } }");
const mod = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const db = new DatabaseSync(":memory:");
const sql = {exec: (q, ...a) => { const rows = db.prepare(q).all(...a); return {toArray: () => rows}; }};
const env = {MARKERS: {get: async () => null, put: async () => {}}};
const vault = new mod.BackupVault({storage: {sql}}, env);
env.VAULT = {idFromName: n => n, get: () => ({fetch: req => vault.fetch(req)})};
const TYPES = {".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".geojson": "application/json"};
http.createServer(async (rq, rs) => {
  const url = new URL(rq.url, STORE);
  if(url.pathname.startsWith("/b/")){
    const chunks = []; for await (const c of rq) chunks.push(c);
    const req = new Request(url, {method: rq.method, headers: rq.headers, body: chunks.length ? Buffer.concat(chunks) : undefined});
    const r = await mod.default.fetch(req, env, {waitUntil(){}});
    console.log(rq.method, "/b/", r.status);
    rs.writeHead(r.status, Object.fromEntries(r.headers)); rs.end(Buffer.from(await r.arrayBuffer())); return;
  }
  if(url.pathname === "/config.json"){ rs.writeHead(200, {"Content-Type": "application/json"}); rs.end(JSON.stringify({store: STORE})); return; }
  if(url.pathname === "/dump"){ rs.writeHead(200); rs.end(JSON.stringify(db.prepare("SELECT * FROM backup").all())); return; }
  const file = path.join(ROOT, path.normalize(url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname)));
  fs.readFile(file, (e, data) => { if(e){ rs.writeHead(404); rs.end(); return; } rs.writeHead(200, {"Content-Type": TYPES[path.extname(file)] || "application/octet-stream"}); rs.end(data); });
}).listen(PORT, "127.0.0.1");
