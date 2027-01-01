// Party marker storage for the NS Crown Land Map.
// Stores each party's markers forever, so a party's map survives even if everyone leaves.
// Marker contents are encrypted on the phones with the party code; this worker only ever
// sees an opaque blob plus a random id and a timestamp, so it can't read anything.
// Membership: phones also send X-Party-Key, a second secret worked out from the party code (never the code itself).
// The first phone to send one for a party registers it (only its SHA-256 is kept); from then on reads and writes
// for that party need it, so knowing a party's id alone gets nothing. Parties no updated phone has reached yet
// still work without it, so older copies of the app keep syncing until they update.
//
//   GET  /m/<topic>          -> {"e": {"<id>": {"t": <ms>, "b": "<blob>"}, ...}}
//   POST /m/<topic>  body    -> {"e": [{"id": "...", "t": <ms>, "b": "<blob>"}, ...]}  (newest wins per id)
//   GET  /wx?f=WSPD&s=&w=&n=&e=&nx=&ny=  -> Environment Canada HRDPS grid (ASCII grid text), fetched from MSC GeoMet
//        and kept in Cloudflare's cache for 15 minutes, so phones get wind even when GeoMet can't be called from a
//        browser, and GeoMet sees one request per area instead of one per phone. Only Nova Scotia-sized boxes allowed.
//        Optional h=2026-12-18T21 asks for that forecast hour (UTC) instead of the current one.
//   GET  /live/<topic>?since=<ms>  (WebSocket, protocols "nscl.v1" and "k.<party key>")
//        -> live party messages: first everything kept since <ms> (12 hours at most), then each new one as it's sent.
//           Each frame is {"t": <server ms>, "m": "<sealed blob>"}; "ping" gets "pong" (answered by Cloudflare, free).
//   GET  /live/<topic>?since=<ms>  (plain HTTPS, header X-Party-Key)  -> {"t": <ms>, "m": [{"t", "m"}, ...]}
//        the same messages for phones on networks that block WebSockets; the app checks every 15 s then.
//   POST /live/<topic>  body: one sealed blob (text), header X-Party-Key  -> {"ok": true, "t": <ms>}
//        Live sharing runs on the app's own relay (a Durable Object per party, free plan, hibernating sockets),
//        not a third-party service. It only ever sees sealed blobs, keeps them 12 hours, and logs nothing.
//   GET  /radar?l=RRAI&list=1                  -> {"times": [...]}: the radar frames ECCC has now (last few hours, UTC)
//   GET  /radar?l=RRAI&s=&w=&n=&e=&t=          -> one radar picture (PNG, web mercator) for a box on a 2-degree grid,
//        so the request only says roughly which region is on screen. l=RRAI is rain, l=RSNO is snow.

import { DurableObject } from "cloudflare:workers";

const ALLOWED_ORIGINS = ["https://ns-crown-land.nscl-f057734a.workers.dev", "https://ewhynot18.github.io", "http://127.0.0.1:8765", "http://localhost:8765"];
const TOPIC = /^nscl_[0-9a-f]{24}$/;
const ID = /^[A-Za-z0-9_-]{4,40}$/;
const MAX_BODY = 256 * 1024;      // per request
const MAX_ENTRIES = 3000;         // per party
const MAX_BLOB = 4000;            // per marker
// What the app's seal() produces: base64 12-byte IV, a dot, base64 AES-GCM ciphertext (16-byte tag minimum).
const BLOB = /^[A-Za-z0-9+/]{16}\.[A-Za-z0-9+/]{22,}={0,2}$/;
const PKEY = /^[A-Za-z0-9_-]{43}$/;   // 32 bytes, base64url, no padding

async function sha256hex(s){
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, "0")).join("");
}
// Same length every time, so the answer can't be guessed a character at a time.
function same(a, b){
  if(typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0; for(let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
// null: no key sent; false: a key was sent but it's malformed; otherwise the key's hash.
async function partyKey(req){
  const k = req.headers.get("X-Party-Key");
  if(k == null || k === "") return null;
  return PKEY.test(k) ? sha256hex(k) : false;
}
const T_MIN = 1577836800000;      // 2020-01-01: older timestamps can't come from the app
const T_SKEW = 24 * 3600 * 1000;  // allow phones whose clocks run up to a day fast

// Per-IP limits (Cloudflare's free rate-limiting binding). Missing binding = no limit, so a local test still works.
async function limited(binding, req, kind){
  if(!binding) return false;
  const ip = req.headers.get("CF-Connecting-IP") || "unknown";
  try{ const {success} = await binding.limit({key: kind + ":" + ip}); return !success; }catch(e){ return false; }
}

// ---------- Environment Canada weather grids ----------
const WX_FIELDS = ["WSPD", "WD", "WGE", "TT", "P0", "PR", "NT"];
const WX_FRESH = 15 * 60 * 1000;      // serve from cache this long
const WX_STALE = 6 * 3600 * 1000;     // if GeoMet fails, an older copy up to this age is better than nothing
const NUM = /^-?\d{1,3}(\.\d{1,4})?$/;
const INT = /^\d{1,3}$/;

function wxUrl(q){
  const f = q.get("f");
  if(!WX_FIELDS.includes(f)) return null;
  const v = {};
  for(const k of ["s", "w", "n", "e"]){ const x = q.get(k) || ""; if(!NUM.test(x)) return null; v[k] = +x; }
  for(const k of ["nx", "ny"]){ const x = q.get(k) || ""; if(!INT.test(x)) return null; v[k] = +x; }
  // Nova Scotia and a margin; small grids only.
  if(v.s < 42.5 || v.n > 48 || v.w < -67.5 || v.e > -59 || v.s >= v.n || v.w >= v.e) return null;
  if(v.nx < 1 || v.ny < 1 || v.nx > 100 || v.ny > 60) return null;
  // optional forecast hour, UTC, as 2026-12-18T21: from 3 hours ago to 48 hours ahead (the model's reach)
  let time = "";
  const h = q.get("h");
  if(h != null){
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}$/.test(h)) return null;
    const t = Date.parse(h + ":00:00Z");
    if(!(t > Date.now() - 7 * 3600e3 && t < Date.now() + 48 * 3600e3)) return null;
    time = "&TIME=" + h + ":00:00Z";
  }
  return "https://geo.weather.gc.ca/geomet?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=HRDPS.CONTINENTAL_" + f +
    "&SUBSETTINGCRS=EPSG:4326&SUBSET=x(" + v.w.toFixed(4) + "," + v.e.toFixed(4) + ")&SUBSET=y(" + v.s.toFixed(4) + "," + v.n.toFixed(4) +
    ")" + time + "&OUTPUTCRS=EPSG:4326&SCALESIZE=x(" + v.nx + "),y(" + v.ny + ")&FORMAT=image/x-aaigrid";
}

// Some GeoMet layers (pressure, precipitation, cloud) only come as GeoTIFF. Turn a small single-band GeoTIFF
// into the same ASCII-grid text the other layers send, so the app reads every field the same way.
// Handles classic TIFF, either byte order, strips or tiles, no compression or deflate, 8/16/32/64-bit numbers.
async function tiffToGrid(buf){
  let b = new Uint8Array(buf), at = -1;
  for(let i = 0; i + 3 < b.length && i < 65536; i++){
    if((b[i] === 0x49 && b[i + 1] === 0x49 && b[i + 2] === 42 && b[i + 3] === 0) || (b[i] === 0x4d && b[i + 1] === 0x4d && b[i + 2] === 0 && b[i + 3] === 42)){ at = i; break; }
  }
  if(at < 0) throw new Error("not a tiff");
  b = b.slice(at);
  const dv = new DataView(b.buffer), le = b[0] === 0x49;
  const u16 = o => dv.getUint16(o, le), u32 = o => dv.getUint32(o, le);
  const ifd = u32(4), n = u16(ifd), tag = {};
  const size = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8};
  for(let i = 0; i < n; i++){
    const e = ifd + 2 + i * 12, id = u16(e), type = u16(e + 2), count = u32(e + 4), bytes = (size[type] || 1) * count;
    const off = bytes > 4 ? u32(e + 8) : e + 8;
    if(type === 2){ tag[id] = new TextDecoder().decode(b.slice(off, off + count)).replace(/\0.*$/, ""); continue; }
    const vals = [];
    for(let j = 0; j < count && j < 100000; j++) vals.push(type === 3 ? u16(off + j * 2) : u32(off + j * 4));
    tag[id] = vals;
  }
  const W = tag[256][0], H = tag[257][0], bits = (tag[258] || [32])[0], comp = (tag[259] || [1])[0];
  const fmt = (tag[339] || [1])[0], pred = (tag[317] || [1])[0], spp = (tag[277] || [1])[0];
  const planar = (tag[284] || [1])[0];
  if(pred !== 1 || (spp > 1 && planar !== 1) || (comp !== 1 && comp !== 8 && comp !== 32946))
    throw new Error("tiff compression " + comp + ", predictor " + pred + ", bands " + spp + ", planar " + planar + ", bits " + bits + ", format " + fmt);
  const tiled = !!tag[322];
  const tw = tiled ? tag[322][0] : W, th = tiled ? tag[323][0] : (tag[278] || [H])[0];
  const offs = tiled ? tag[324] : tag[273], lens = tiled ? tag[325] : tag[279];
  const bpp = bits / 8, across = Math.ceil(W / tw);
  const read = (v, o) => fmt === 3 ? (bits === 64 ? v.getFloat64(o, le) : v.getFloat32(o, le))
    : fmt === 2 ? (bits === 8 ? v.getInt8(o) : bits === 16 ? v.getInt16(o, le) : v.getInt32(o, le))
    : (bits === 8 ? v.getUint8(o) : bits === 16 ? v.getUint16(o, le) : v.getUint32(o, le));
  const out = new Float64Array(W * H).fill(NaN);
  for(let k = 0; k < offs.length; k++){
    let chunk = b.slice(offs[k], offs[k] + lens[k]);
    if(comp !== 1) chunk = new Uint8Array(await new Response(new Blob([chunk]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
    const v = new DataView(chunk.buffer);
    const x0 = tiled ? (k % across) * tw : 0, y0 = tiled ? Math.floor(k / across) * th : k * th;
    for(let y = 0; y < th; y++) for(let x = 0; x < tw; x++){
      const o = (y * tw + x) * bpp * spp, X = x0 + x, Y = y0 + y;   // first band only
      if(X < W && Y < H && o + bpp <= chunk.length) out[Y * W + X] = read(v, o);
    }
  }
  const nd = tag[42113] != null ? +tag[42113] : NaN;
  const rows = [];
  for(let y = 0; y < H; y++){
    const r = [];
    for(let x = 0; x < W; x++){ const v = out[y * W + x]; r.push(!isFinite(v) || v === nd || Math.abs(v) > 1e30 ? "-9999" : String(+v.toPrecision(6))); }
    rows.push(r.join(" "));
  }
  return "ncols " + W + "\nnrows " + H + "\nNODATA_value -9999\n" + rows.join("\n") + "\n";
}

async function weather(req, env, ctx, url){
  if(req.method !== "GET") return json(req, {error: "method"}, 405);
  const src = wxUrl(url.searchParams);
  if(!src) return json(req, {error: "bad request"}, 400);
  if(await limited(env.WX_LIMIT, req, "x")) return json(req, {error: "slow down"}, 429);
  const cache = (typeof caches !== "undefined" && caches.default) || null;
  const key = new Request("https://wx-cache.invalid/" + encodeURIComponent(src));
  const send = (text, fetched, how) => new Response(text, {headers: {"Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store", "X-Fetched": String(fetched), "X-Source": how, ...cors(req)}});
  let old = null, oldAt = 0;
  if(cache){
    try{ old = await cache.match(key); oldAt = old ? +old.headers.get("X-Fetched") || 0 : 0; }catch(e){ old = null; }
    if(old && Date.now() - oldAt < WX_FRESH) return send(await old.text(), oldAt, "cache");
  }
  let why = "";
  for(let i = 0; i < 2; i++){
    try{
      const r = await fetch(src, {signal: AbortSignal.timeout(20000), headers: {"User-Agent": "NS-Hunting-app (free; wind layer)"}});
      let text = await r.text();
      if(r.ok && !text.includes("ncols") && /FORMAT/.test(text)){
        // this layer has no ASCII grid output: ask for GeoTIFF and convert it here
        const t2 = await fetch(src.replace("image/x-aaigrid", "image/tiff"), {signal: AbortSignal.timeout(20000), headers: {"User-Agent": "NS-Hunting-app (free; wind layer)"}});
        const buf = await t2.arrayBuffer();
        try{ text = await tiffToGrid(buf); }
        catch(e){ text = new TextDecoder().decode(buf.slice(0, 600)); if(!/ExceptionText/.test(text)) text = "<ExceptionText>tiff: " + e.message + "</ExceptionText>"; }
      }
      if(r.ok && text.includes("ncols")){
        const now = Date.now();
        if(cache) ctx.waitUntil(cache.put(key, new Response(text, {headers: {"Content-Type": "text/plain", "Cache-Control": "public, max-age=21600", "X-Fetched": String(now)}})).catch(() => {}));
        return send(text, now, "geomet");
      }
      // GeoMet answers some refusals with 200 and an XML exception: pass its reason on, so the app's chip can say it
      const ex = /<(?:ows:)?ExceptionText>([^<]{1,200})/.exec(text);
      why = "geomet " + r.status + (ex ? ": " + ex[1].replace(/[^\w .,:()-]/g, "").trim() : "");
    }catch(e){ why = "geomet " + (e && e.name === "TimeoutError" ? "timeout" : "unreachable"); }
  }
  if(old && Date.now() - oldAt < WX_STALE) return send(await old.text(), oldAt, "stale");
  return json(req, {error: why}, 502);
}

// ---------- Environment Canada weather radar (1 km composite, rain and snow) ----------
const RADAR = {RRAI: "RADAR_1KM_RRAI", RSNO: "RADAR_1KM_RSNO"};
const GEOMET_WMS = "https://geo.weather.gc.ca/geomet?SERVICE=WMS&VERSION=1.3.0";
const RT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const EVEN = /^-?\d{1,3}$/;
const merc = (lng, lat) => [lng * 20037508.34 / 180, Math.log(Math.tan((90 + lat) * Math.PI / 360)) * 6378137];

// "2026-12-18T12:00:00Z/2026-12-18T15:00:00Z/PT6M" -> every frame time, newest last, as 2026-12-18T15:00
function framesFrom(dim){
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::\d{2})?Z\/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::\d{2})?Z\/PT(\d+)M$/.exec(dim.trim());
  if(!m) return [];
  const a = Date.parse(m[1] + ":00Z"), b = Date.parse(m[2] + ":00Z"), step = +m[3] * 60e3;
  if(!(a <= b) || !(step >= 60e3)) return [];
  const out = [];
  for(let t = b; t >= a && out.length < 40; t -= step) out.unshift(new Date(t).toISOString().slice(0, 16));
  return out;
}

async function radar(req, env, ctx, url){
  if(req.method !== "GET") return json(req, {error: "method"}, 405);
  const q = url.searchParams, layer = RADAR[q.get("l")];
  if(!layer) return json(req, {error: "bad request"}, 400);
  if(await limited(env.WX_LIMIT, req, "x")) return json(req, {error: "slow down"}, 429);
  const cache = (typeof caches !== "undefined" && caches.default) || null;
  const ua = {"User-Agent": "NS-Hunting-app (free; radar layer)"};

  if(q.get("list") === "1"){
    const src = GEOMET_WMS + "&REQUEST=GetCapabilities&LAYER=" + layer;
    const key = new Request("https://radar-cache.invalid/list/" + layer);
    if(cache){
      try{ const old = await cache.match(key); if(old && Date.now() - (+old.headers.get("X-Fetched") || 0) < 2 * 60e3) return json(req, JSON.parse(await old.text())); }catch(e){}
    }
    try{
      const r = await fetch(src, {signal: AbortSignal.timeout(20000), headers: ua});
      const xml = await r.text();
      const dim = /<Dimension[^>]*name="time"[^>]*>([^<]+)<\/Dimension>/i.exec(xml);
      const times = dim ? framesFrom(dim[1]) : [];
      if(!times.length) return json(req, {error: "geomet " + r.status}, 502);
      const body = {times};
      if(cache) ctx.waitUntil(cache.put(key, new Response(JSON.stringify(body), {headers: {"Cache-Control": "public, max-age=600", "X-Fetched": String(Date.now())}})).catch(() => {}));
      return json(req, body);
    }catch(e){ return json(req, {error: "geomet unreachable"}, 502); }
  }

  const v = {};
  for(const k of ["s", "w", "n", "e"]){ const x = q.get(k) || ""; if(!EVEN.test(x) || +x % 2) return json(req, {error: "bad request"}, 400); v[k] = +x; }
  const t = q.get("t") || "";
  const tm = RT.test(t) ? Date.parse(t + ":00Z") : NaN;
  if(v.s < 38 || v.n > 74 || v.w < -144 || v.e > -48 || v.n - v.s < 2 || v.n - v.s > 8 || v.e - v.w < 2 || v.e - v.w > 12 ||
     !(tm > Date.now() - 5 * 3600e3 && tm < Date.now() + 10 * 60e3)) return json(req, {error: "bad request"}, 400);
  const [x0, y0] = merc(v.w, v.s), [x1, y1] = merc(v.e, v.n);
  const width = Math.round((v.e - v.w) * 80), height = Math.min(1200, Math.round(width * (y1 - y0) / (x1 - x0)));
  const src = GEOMET_WMS + "&REQUEST=GetMap&LAYERS=" + layer + "&STYLES=&CRS=EPSG:3857&BBOX=" + [x0, y0, x1, y1].map(n => n.toFixed(1)).join(",") +
    "&WIDTH=" + width + "&HEIGHT=" + height + "&FORMAT=image/png&TRANSPARENT=TRUE&TIME=" + t + ":00Z";
  const key = new Request("https://radar-cache.invalid/" + encodeURIComponent(src));
  const send = (body, how) => new Response(body, {headers: {"Content-Type": "image/png", "Cache-Control": "no-store", "X-Source": how, ...cors(req)}});
  if(cache){ try{ const old = await cache.match(key); if(old) return send(await old.arrayBuffer(), "cache"); }catch(e){} }
  try{
    const r = await fetch(src, {signal: AbortSignal.timeout(20000), headers: ua});
    const ct = r.headers.get("Content-Type") || "";
    if(!r.ok || !ct.startsWith("image/png")) return json(req, {error: "geomet " + r.status}, 502);
    const buf = await r.arrayBuffer();
    // a past frame never changes, so keep it for the whole loop window
    if(cache) ctx.waitUntil(cache.put(key, new Response(buf, {headers: {"Content-Type": "image/png", "Cache-Control": "public, max-age=18000"}})).catch(() => {}));
    return send(buf, "geomet");
  }catch(e){ return json(req, {error: "geomet unreachable"}, 502); }
}

// ---------- Backup codes ----------
// A phone's party list, settings, markers and tracks, sealed with its backup code. All this worker gets is an id and a write key that
// were worked out from the code (only the key's SHA-256 is kept) and ciphertext it has no way to open.
const BACKUP_ID = /^[0-9a-f]{32}$/;
const BACKUP_MAX = 192 * 1024;     // characters in one backup (the app thins and trims tracks to stay under this)
const BACKUPS_TOTAL = 10000;       // most backups kept at once, so storage stays inside the free plan
const BACKUPS_PER_DAY = 200;       // most new ones in a day, so nobody can fill that in one go

// One object holds every backup, so the two limits above can be counted.
export class BackupVault extends DurableObject {
  constructor(ctx, env){
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS backup (id TEXT PRIMARY KEY, k TEXT NOT NULL, t INTEGER NOT NULL, b TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS count (k TEXT PRIMARY KEY, n INTEGER NOT NULL)");
  }
  count(k){ const r = this.sql.exec("SELECT n FROM count WHERE k = ?", k).toArray()[0]; return r ? r.n : 0; }
  add(k, n){ this.sql.exec("INSERT INTO count (k, n) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET n = n + ?", k, n, n); }
  async fetch(req){
    const id = new URL(req.url).pathname.slice(1), pk = req.headers.get("X-PK") || "";
    const reply = (body, status = 200) => new Response(JSON.stringify(body), {status});
    const body = req.method === "POST" ? await req.text() : "";
    const row = this.sql.exec("SELECT k, t, b FROM backup WHERE id = ?", id).toArray()[0];
    // a wrong key gets the same answer as a backup that isn't there
    if(row && !same(pk, row.k)) return reply({error: "none"}, 404);
    if(req.method === "GET") return row ? reply({t: row.t, b: row.b}) : reply({error: "none"}, 404);
    if(req.method === "DELETE"){
      if(row){ this.sql.exec("DELETE FROM backup WHERE id = ?", id); this.add("total", -1); }
      return reply({ok: true});
    }
    const t = Date.now();
    if(row) this.sql.exec("UPDATE backup SET t = ?, b = ? WHERE id = ?", t, body, id);
    else {
      const day = "day:" + new Date(t).toISOString().slice(0, 10);
      if(this.count("total") >= BACKUPS_TOTAL || this.count(day) >= BACKUPS_PER_DAY) return reply({error: "full"}, 503);
      this.sql.exec("DELETE FROM count WHERE k LIKE 'day:%' AND k <> ?", day);
      this.sql.exec("INSERT INTO backup (id, k, t, b) VALUES (?, ?, ?, ?)", id, pk, t, body);
      this.add("total", 1); this.add(day, 1);
    }
    return reply({ok: true, t});
  }
}

async function backup(req, env, id){
  if(!env.VAULT) return json(req, {error: "backups not set up"}, 503);
  if(!["GET", "POST", "DELETE"].includes(req.method)) return json(req, {error: "method"}, 405);
  if(await limited(env.BACKUP_LIMIT, req, "b")) return json(req, {error: "slow down"}, 429);
  const k = req.headers.get("X-Backup-Key") || "";
  if(!PKEY.test(k)) return json(req, {error: "none"}, 404);
  let body;
  if(req.method === "POST"){
    if((+req.headers.get("Content-Length") || 0) > BACKUP_MAX) return json(req, {error: "too big"}, 413);
    body = await req.text();
    if(body.length > BACKUP_MAX) return json(req, {error: "too big"}, 413);
    if(!BLOB.test(body)) return json(req, {error: "bad backup"}, 400);
  }
  const stub = env.VAULT.get(env.VAULT.idFromName("vault"));
  const r = await stub.fetch(new Request("https://vault/" + id, {method: req.method, headers: {"X-PK": await sha256hex(k)}, body}));
  return json(req, await r.json(), r.status);
}

// ---------- Live party relay ----------
const LIVE_KEEP = 12 * 3600 * 1000;   // how long a party's messages are kept for phones that were out of signal
const LIVE_MAX = 400;                 // and at most this many
const LIVE_BLOB = 48 * 1024;          // a marker snapshot (40 markers) is the biggest message the app sends
const LIVE_SOCKETS = 40;              // phones listening to one party at once
const LIVE_BLOB_RE = /^[A-Za-z0-9+/]{16}\.[A-Za-z0-9+/]{22,}={0,2}$/;

// One of these per party (named by its topic). Phones listen on hibernating WebSockets, so an idle party
// costs nothing; messages are kept in the object's own SQLite storage for 12 hours, then deleted.
export class PartyRelay extends DurableObject {
  constructor(ctx, env){
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS msg (seq INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, b TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }
  // the party's member key hash. The first phone to reach this party registers it; if the marker backup already
  // knows this party, its key is used instead (the worker looks that up only the first time, when asked to).
  member(pk, req){
    const row = this.sql.exec("SELECT v FROM meta WHERE k = 'pk'").toArray()[0];
    if(row) return same(pk, row.v) ? "ok" : "no";
    if(!req.headers.has("X-Known")) return "ask";
    const known = req.headers.get("X-Known");
    if(known && !same(pk, known)) return "no";
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('pk', ?)", pk);
    return "ok";
  }
  async fetch(req){
    const url = new URL(req.url);
    const pk = req.headers.get("X-PK") || "";
    const m = pk ? this.member(pk, req) : "no";
    if(m === "ask") return new Response("register", {status: 428});
    if(m !== "ok") return new Response("not a member", {status: 403});
    if(url.pathname === "/sub"){
      if(this.ctx.getWebSockets().length >= LIVE_SOCKETS) return new Response("too many phones", {status: 429});
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      let since = +url.searchParams.get("since") || 0;
      since = Math.max(since, Date.now() - LIVE_KEEP);
      const rows = this.sql.exec("SELECT t, b FROM (SELECT seq, t, b FROM msg WHERE t > ? ORDER BY seq DESC LIMIT ?) ORDER BY seq", since, LIVE_MAX).toArray();
      for(const r of rows) pair[1].send(JSON.stringify({t: r.t, m: r.b}));
      pair[1].send(JSON.stringify({ready: true, t: Date.now()}));
      return new Response(null, {status: 101, webSocket: pair[0], headers: {"Sec-WebSocket-Protocol": "nscl.v1"}});
    }
    if(url.pathname === "/poll"){
      // for phones on networks that block WebSockets: what was sent after "since" (12 hours at most)
      let since = +url.searchParams.get("since") || 0;
      since = Math.max(since, Date.now() - LIVE_KEEP);
      const rows = this.sql.exec("SELECT t, b FROM (SELECT seq, t, b FROM msg WHERE t > ? ORDER BY seq DESC LIMIT ?) ORDER BY seq", since, LIVE_MAX).toArray();
      return new Response(JSON.stringify({t: Date.now(), m: rows.map(r => ({t: r.t, m: r.b}))}), {headers: {"Content-Type": "application/json"}});
    }
    if(url.pathname === "/pub"){
      const b = await req.text();
      if(!b || b.length > LIVE_BLOB || !LIVE_BLOB_RE.test(b)) return new Response("bad message", {status: 400});
      const t = Date.now();
      this.sql.exec("INSERT INTO msg (t, b) VALUES (?, ?)", t, b);
      const frame = JSON.stringify({t, m: b});
      for(const ws of this.ctx.getWebSockets()){ try{ ws.send(frame); }catch(e){} }
      if(await this.ctx.storage.getAlarm() == null) await this.ctx.storage.setAlarm(t + 3600 * 1000);
      return new Response(String(t));
    }
    return new Response("not found", {status: 404});
  }
  // hourly clean-up while the party has messages: older than 12 hours, or past the cap, are deleted
  async alarm(){
    const cut = Date.now() - LIVE_KEEP;
    this.sql.exec("DELETE FROM msg WHERE t < ?", cut);
    this.sql.exec("DELETE FROM msg WHERE seq <= (SELECT MAX(seq) FROM msg) - ?", LIVE_MAX);
    const left = this.sql.exec("SELECT COUNT(*) AS n FROM msg").toArray()[0].n;
    if(left > 0) await this.ctx.storage.setAlarm(Date.now() + 3600 * 1000);
  }
  webSocketMessage(ws, msg){}     // phones only listen; "ping" is answered automatically
  webSocketClose(ws, code){ try{ ws.close(code === 1005 || code === 1006 ? 1000 : code, "bye"); }catch(e){} }
  webSocketError(ws){ try{ ws.close(1011, "error"); }catch(e){} }
}

async function live(req, env, topic){
  if(!env.RELAY) return json(req, {error: "relay not set up"}, 503);
  const stub = env.RELAY.get(env.RELAY.idFromName(topic));
  // ask the party's relay; the first time it's reached it asks for the key the marker backup already has, if any
  const call = async make => {
    let r = await stub.fetch(make(null));
    if(r.status === 428){
      const reg = await env.MARKERS.get("p:" + topic, "json");
      r = await stub.fetch(make((reg && reg.v) || ""));
    }
    return r;
  };
  if(req.method === "GET"){
    if((req.headers.get("Upgrade") || "").toLowerCase() !== "websocket"){
      // plain HTTPS check for new messages, used when a network blocks WebSockets
      if(await limited(env.POLL_LIMIT, req, "g")) return json(req, {error: "slow down"}, 429);
      const pk = await partyKey(req);
      if(!pk) return json(req, {error: "not a member"}, 403);
      let since = new URL(req.url).searchParams.get("since") || "0";
      if(!/^\d{1,15}$/.test(since)) since = "0";
      const r = await call(known => new Request("https://relay/poll?since=" + since, {headers: Object.assign({"X-PK": pk}, known != null ? {"X-Known": known} : {})}));
      if(!r.ok) return json(req, {error: await r.text()}, r.status);
      return json(req, await r.json());
    }
    const o = req.headers.get("Origin") || "";
    if(o && !ALLOWED_ORIGINS.includes(o)) return json(req, {error: "origin"}, 403);
    if(await limited(env.SUB_LIMIT, req, "s")) return json(req, {error: "slow down"}, 429);
    const prot = (req.headers.get("Sec-WebSocket-Protocol") || "").split(",").map(x => x.trim());
    if(!prot.includes("nscl.v1")) return json(req, {error: "protocol"}, 400);
    const k = (prot.find(x => x.startsWith("k.")) || "").slice(2);
    if(!PKEY.test(k)) return json(req, {error: "not a member"}, 403);
    const pk = await sha256hex(k);
    let since = new URL(req.url).searchParams.get("since") || "0";
    if(!/^\d{1,15}$/.test(since)) since = "0";
    const r = await call(known => {
      const h = new Headers(req.headers);
      h.delete("Sec-WebSocket-Protocol"); h.set("X-PK", pk);
      if(known != null) h.set("X-Known", known);
      return new Request("https://relay/sub?since=" + since, {headers: h});
    });
    if(r.status !== 101) return json(req, {error: await r.text()}, r.status);
    return r;
  }
  if(req.method === "POST"){
    if(await limited(env.PUB_LIMIT, req, "p")) return json(req, {error: "slow down"}, 429);
    const pk = await partyKey(req);
    if(!pk) return json(req, {error: "not a member"}, 403);
    const len = +req.headers.get("Content-Length") || 0;
    if(len > LIVE_BLOB) return json(req, {error: "too big"}, 413);
    const body = await req.text();
    if(body.length > LIVE_BLOB) return json(req, {error: "too big"}, 413);
    const r = await call(known => new Request("https://relay/pub", {method: "POST", headers: known != null ? {"X-PK": pk, "X-Known": known} : {"X-PK": pk}, body}));
    if(!r.ok) return json(req, {error: await r.text()}, r.status);
    return json(req, {ok: true, t: +(await r.text())});
  }
  return json(req, {error: "method"}, 405);
}

function cors(req){
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Party-Key, X-Backup-Key",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
const json = (req, body, status = 200) => new Response(JSON.stringify(body), {status, headers: {"Content-Type": "application/json", "Cache-Control": "no-store", ...cors(req)}});

export default {
  async fetch(req, env, ctx){
    if(req.method === "OPTIONS") return new Response(null, {status: 204, headers: cors(req)});
    const url = new URL(req.url);
    if(url.pathname === "/wx") return weather(req, env, ctx, url);
    if(url.pathname === "/radar") return radar(req, env, ctx, url);
    const lv = /^\/live\/([^/]+)$/.exec(url.pathname);
    if(lv){ if(!TOPIC.test(lv[1])) return json(req, {error: "not found"}, 404); return live(req, env, lv[1]); }
    const bk = /^\/b\/([^/]+)$/.exec(url.pathname);
    if(bk){ if(!BACKUP_ID.test(bk[1])) return json(req, {error: "not found"}, 404); return backup(req, env, bk[1]); }
    const m = /^\/m\/([^/]+)$/.exec(url.pathname);
    if(!m || !TOPIC.test(m[1])) return json(req, {error: "not found"}, 404);
    const key = "p:" + m[1];

    const nope = () => json(req, {error: "not a member"}, 403);

    if(req.method === "GET"){
      if(await limited(env.READ_LIMIT, req, "r")) return json(req, {error: "slow down"}, 429);
      const pk = await partyKey(req);
      if(pk === false) return nope();
      const cur = await env.MARKERS.get(key, "json");
      if(cur && cur.v){ if(!pk || !same(pk, cur.v)) return nope(); }
      else if(cur && pk){ cur.v = pk; await env.MARKERS.put(key, JSON.stringify(cur)); }   // first updated phone registers the party
      return json(req, {e: (cur && cur.e) || {}});
    }

    if(req.method === "POST"){
      if(await limited(env.WRITE_LIMIT, req, "w")) return json(req, {error: "slow down"}, 429);
      if(!/^application\/json\b/i.test(req.headers.get("Content-Type") || "")) return json(req, {error: "json only"}, 415);
      const len = +req.headers.get("Content-Length") || 0;
      if(len > MAX_BODY) return json(req, {error: "too big"}, 413);
      let body;
      try{ const txt = await req.text(); if(txt.length > MAX_BODY) return json(req, {error: "too big"}, 413); body = JSON.parse(txt); }
      catch(e){ return json(req, {error: "bad json"}, 400); }
      const incoming = Array.isArray(body && body.e) ? body.e : [];
      const now = Date.now();
      const valid = incoming.slice(0, 500).filter(x => x && ID.test(x.id || "") && Number.isFinite(x.t) && x.t > T_MIN && x.t < now + T_SKEW
        && typeof x.b === "string" && x.b.length <= MAX_BLOB && BLOB.test(x.b));
      if(!valid.length) return json(req, {error: "nothing valid"}, 400);
      const pk = await partyKey(req);
      if(pk === false) return nope();
      const cur = (await env.MARKERS.get(key, "json")) || {e: {}};
      let changed = false;
      if(cur.v){ if(!pk || !same(pk, cur.v)) return nope(); }
      else if(pk){ cur.v = pk; changed = true; }
      for(const x of valid){
        const old = cur.e[x.id];
        if(old && old.t >= x.t) continue;
        if(!old && Object.keys(cur.e).length >= MAX_ENTRIES) continue;
        cur.e[x.id] = {t: x.t, b: x.b};
        changed = true;
      }
      if(changed) await env.MARKERS.put(key, JSON.stringify(cur));
      return json(req, {ok: true, n: Object.keys(cur.e).length});
    }
    return json(req, {error: "method"}, 405);
  }
};
