// Party marker storage for the NS Crown Land Map.
// Stores each party's markers forever, so a party's map survives even if everyone leaves.
// Marker contents are encrypted on the phones with the party code; this worker only ever
// sees an opaque blob plus a random id and a timestamp, so it can't read anything.
//
//   GET  /m/<topic>          -> {"e": {"<id>": {"t": <ms>, "b": "<blob>"}, ...}}
//   POST /m/<topic>  body    -> {"e": [{"id": "...", "t": <ms>, "b": "<blob>"}, ...]}  (newest wins per id)

const ALLOWED_ORIGINS = ["https://ns-crown-land.nscl-f057734a.workers.dev", "https://ewhynot18.github.io", "http://127.0.0.1:8765", "http://localhost:8765"];
const TOPIC = /^nscl_[0-9a-f]{24}$/;
const ID = /^[A-Za-z0-9_-]{4,40}$/;
const MAX_BODY = 256 * 1024;      // per request
const MAX_ENTRIES = 3000;         // per party
const MAX_BLOB = 4000;            // per marker

function cors(req){
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
const json = (req, body, status = 200) => new Response(JSON.stringify(body), {status, headers: {"Content-Type": "application/json", "Cache-Control": "no-store", ...cors(req)}});

export default {
  async fetch(req, env){
    if(req.method === "OPTIONS") return new Response(null, {status: 204, headers: cors(req)});
    const url = new URL(req.url);
    const m = /^\/m\/([^/]+)$/.exec(url.pathname);
    if(!m || !TOPIC.test(m[1])) return json(req, {error: "not found"}, 404);
    const key = "p:" + m[1];

    if(req.method === "GET"){
      const cur = await env.MARKERS.get(key, "json");
      return json(req, {e: (cur && cur.e) || {}});
    }

    if(req.method === "POST"){
      const len = +req.headers.get("Content-Length") || 0;
      if(len > MAX_BODY) return json(req, {error: "too big"}, 413);
      let body;
      try{ const txt = await req.text(); if(txt.length > MAX_BODY) return json(req, {error: "too big"}, 413); body = JSON.parse(txt); }
      catch(e){ return json(req, {error: "bad json"}, 400); }
      const incoming = Array.isArray(body && body.e) ? body.e : [];
      const cur = (await env.MARKERS.get(key, "json")) || {e: {}};
      let changed = false;
      for(const x of incoming.slice(0, 500)){
        if(!x || !ID.test(x.id || "") || typeof x.t !== "number" || typeof x.b !== "string" || x.b.length > MAX_BLOB) continue;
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
