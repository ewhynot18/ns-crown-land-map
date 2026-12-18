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
const WX_FIELDS = ["WSPD", "WD", "WGE", "TT"];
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
    if(!(t > Date.now() - 3 * 3600e3 && t < Date.now() + 48 * 3600e3)) return null;
    time = '&SUBSET=time("' + h + ':00:00Z")';
  }
  return "https://geo.weather.gc.ca/geomet?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=HRDPS.CONTINENTAL_" + f +
    "&SUBSETTINGCRS=EPSG:4326&SUBSET=x(" + v.w.toFixed(4) + "," + v.e.toFixed(4) + ")&SUBSET=y(" + v.s.toFixed(4) + "," + v.n.toFixed(4) +
    ")" + time + "&OUTPUTCRS=EPSG:4326&SCALESIZE=x(" + v.nx + "),y(" + v.ny + ")&FORMAT=image/x-aaigrid";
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
      const text = await r.text();
      if(r.ok && text.includes("ncols")){
        const now = Date.now();
        if(cache) ctx.waitUntil(cache.put(key, new Response(text, {headers: {"Content-Type": "text/plain", "Cache-Control": "public, max-age=21600", "X-Fetched": String(now)}})).catch(() => {}));
        return send(text, now, "geomet");
      }
      why = "geomet " + r.status;
    }catch(e){ why = "geomet " + (e && e.name === "TimeoutError" ? "timeout" : "unreachable"); }
  }
  if(old && Date.now() - oldAt < WX_STALE) return send(await old.text(), oldAt, "stale");
  return json(req, {error: why}, 502);
}

function cors(req){
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Party-Key",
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
