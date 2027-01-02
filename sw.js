// Keeps the app, crown land data and map tiles you've viewed on the phone,
// so it keeps working with no cell signal. The full offline street map is
// saved separately by the page itself (Save offline map button).
const APP = "crown-app-v105";
const TILES = "crown-tiles-v1";
// Satellite (Esri) tiles live in their own cache with their own rules, set by Esri's terms and its 24-hour cache time:
// each is refreshed once it's 12 hours old and there's signal, never kept past 24 hours while the phone can fetch it again,
// and kept with no signal until it can be (so a trip with no service doesn't lose the map).
const ESRI = /^https:\/\/(ibasemaps-api|static-map-tiles-api)\.arcgis\.com\//;
const ESRI_CACHE = "crown-esri-v1", ESRI_INDEX = "/__esri-index";
const H12 = 12 * 3600e3, H24 = 24 * 3600e3;
const KEEP_FRESH = 7 * 24 * 3600e3;   // only tiles viewed in the last 7 days get the background refresh
const MAX_REFRESH = 1500;             // at most this many per sweep, most recently viewed first
const SHELL = ["./", "index.html", "crown.geojson", "protected.geojson", "canoe.geojson", "trails.geojson", "paddle.geojson", "deer.geojson", "gold.geojson", "manifest.json", "prov/index.json", "prov/canada.geojson",
  "icon-192.png", "icon-512.png", "icon-180.png", "nsprd-licence.pdf", "nrr-data-licence.txt",
  "app.js", "hunt.js", "backup.js", "game.js", "vendor/leaflet.js", "vendor/leaflet.css", "vendor/pmtiles.js", "vendor/protomaps-leaflet.js",
  "vendor/images/marker-icon.png", "vendor/images/marker-icon-2x.png", "vendor/images/marker-shadow.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
// A map image only counts if it arrived whole: one cut off by weak signal draws as a black square.
// PNGs end with an IEND chunk, JPEGs with FF D9.
function wholeImage(buf){
  const b = new Uint8Array(buf), n = b.length;
  if(n < 64) return false;
  if(b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47)
    return b[n-8] === 0x49 && b[n-7] === 0x45 && b[n-6] === 0x4E && b[n-5] === 0x44 && b[n-4] === 0xAE && b[n-3] === 0x42 && b[n-2] === 0x60 && b[n-1] === 0x82;
  if(b[0] === 0xFF && b[1] === 0xD8){ for(let i = n - 1; i > n - 32 && i > 0; i--) if(b[i - 1] === 0xFF && b[i] === 0xD9) return true; return false; }
  return false;
}
// clear out map images saved by older versions without that check (unreadable or cut off)
async function cleanTiles(){
  const c = await caches.open(TILES);
  for(const req of await c.keys()){
    if(ESRI.test(req.url)){   // saved for good by older versions: move to the 24-hour cache, marked as old so it goes once it can be fetched again
      const r = await c.match(req), ix = await loadIdx();
      if(r && !ix[req.url]){ await (await caches.open(ESRI_CACHE)).put(req.url, r); ix[req.url] = {f: 0, v: 0}; }
      await c.delete(req); continue;
    }
    const r = await c.match(req);
    let ok = false;
    try{ ok = !!r && r.type !== "opaque" && wholeImage(await r.clone().arrayBuffer()); }catch(e){}
    if(!ok) await c.delete(req);
  }
}
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("crown-app-") && k !== APP).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => cleanTiles().then(flushIdx).catch(() => {}))
));

// map images kept once viewed, so those areas work offline: topo (NRCan Toporama), property lines (NS map service), hillshade and slope (NRCan)
const isTile = u => /maps\.geogratis\.gc\.ca\/wms|nsgiwa2\.novascotia\.ca\/arcgis\/rest\/services\/PLAN\/PLAN_NSPRD_NoLabels_WM84\/MapServer\/export|datacube\.services\.geo\.ca\/wrapper\/ogc\/elevation-hrdem-mosaic/.test(u);

self.addEventListener("fetch", e => {
  const url = e.request.url;
  if(e.request.method !== "GET") return;
  if(url.includes("/basemap/")) return;
  if(ESRI.test(url)){ e.respondWith(esriTile(e, url)); return; }
  if(/\/prov\/[a-z]{2}\//.test(url)) return;          // a province's pack: kept by the page itself once loaded
  if(/\/live\//.test(url) && !url.startsWith(self.location.origin)) return;   // live party sharing: never cache
  if(new URL(url).origin !== self.location.origin && !isTile(url)) return; // big offline map parts: handled by the page
  if(isTile(url)){
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(url);
      if(hit) return hit;
      // fetched in a readable (CORS) mode so the image can be checked; a cut-off one gets one more try and is never saved
      for(let attempt = 0; attempt < 2; attempt++){
        try{
          const r = await fetch(url, {mode:"cors", credentials:"omit"});
          if(!r.ok) return r;
          const buf = await r.arrayBuffer(), type = r.headers.get("Content-Type") || "image/png";
          if(wholeImage(buf)){
            const make = () => new Response(buf, {status:200, headers:{"Content-Type":type}});
            await c.put(url, make());
            return make();
          }
        }catch(err){
          if(attempt) return fetch(e.request).catch(() => new Response("", {status:504}));
        }
      }
      return new Response("", {status:504});   // blank beats a black square; it loads again next time the map moves
    }));
    return;
  }
  e.respondWith(fetch(e.request, {cache:"no-cache"}).then(r => {
    if(r.status === 200){ const copy = r.clone(); caches.open(APP).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch:true}).then(h => h || caches.match("index.html"))));
});

// ---- Satellite (Esri) tiles: 24-hour cache with a 12-hour refresh ----
// Fetches a map image readably; gives back a fresh Response if it arrived whole, the server's own reply if it said no,
// or null if there was no signal (or it never arrived whole).
async function grab(url, ms){
  for(let attempt = 0; attempt < 2; attempt++){
    const ctl = new AbortController(), t = ms ? setTimeout(() => ctl.abort(), ms) : 0;
    try{
      const r = await fetch(url, {mode:"cors", credentials:"omit", signal: ctl.signal});
      if(!r.ok) return r;
      const buf = await r.arrayBuffer(), type = r.headers.get("Content-Type") || "image/png";
      if(wholeImage(buf)) return new Response(buf, {status:200, headers:{"Content-Type":type}});
    }catch(err){ if(ctl.signal.aborted) return null; }
    finally{ clearTimeout(t); }
  }
  return null;
}
let esriIdx = null, idxSave = null;
async function loadIdx(){
  if(esriIdx) return esriIdx;
  try{ const r = await (await caches.open(ESRI_CACHE)).match(ESRI_INDEX); esriIdx = r ? await r.json() : {}; }catch(e){ esriIdx = {}; }
  return esriIdx;
}
async function flushIdx(){
  if(!esriIdx) return;
  await (await caches.open(ESRI_CACHE)).put(ESRI_INDEX, new Response(JSON.stringify(esriIdx), {headers:{"Content-Type":"application/json"}}));
}
function saveIdxSoon(){   // many tiles arrive at once: write the index once they settle
  if(!idxSave) idxSave = new Promise(res => setTimeout(() => { idxSave = null; flushIdx().catch(() => {}).then(res); }, 3000));
  return idxSave;
}
async function esriTile(e, url){
  const c = await caches.open(ESRI_CACHE), ix = await loadIdx(), now = Date.now();
  const hit = await c.match(url), m = ix[url];
  if(hit && m && now - m.f < H12){
    if(now - m.v > 3600e3){ m.v = now; e.waitUntil(saveIdxSoon()); }
    return hit;
  }
  const got = await grab(url, hit ? 8000 : 0);   // with a saved copy to fall back on, don't wait long on weak signal
  if(got && got.ok){
    await c.put(url, got.clone()); ix[url] = {f: now, v: now}; e.waitUntil(saveIdxSoon());
    return got;
  }
  if(hit){ if(m){ m.v = now; e.waitUntil(saveIdxSoon()); } return hit; }   // no signal: the saved copy, however old
  return got || new Response("", {status:504});
}
let sweeping = false, lastSweep = 0;
async function sweepEsri(){
  if(sweeping || Date.now() - lastSweep < 10 * 60e3) return;
  sweeping = true; lastSweep = Date.now();
  try{
    const c = await caches.open(ESRI_CACHE), ix = await loadIdx();
    const have = new Set((await c.keys()).map(r => r.url).filter(u => ESRI.test(u)));
    for(const u of Object.keys(ix)) if(!have.has(u)) delete ix[u];
    for(const u of have) if(!ix[u]) ix[u] = {f: 0, v: 0};
    let now = Date.now(), reached = false, dropped = false;
    const due = Object.entries(ix).filter(([u, m]) => now - m.f >= H12 && now - m.v < KEEP_FRESH)
      .sort((a, b) => b[1].v - a[1].v).slice(0, MAX_REFRESH);
    for(const [u] of due){
      const r = await grab(u, 15000);
      if(r && r.ok){ await c.put(u, r); ix[u].f = Date.now(); reached = true; }
      else if(!r){ dropped = true; break; }   // signal gone: stop, and throw nothing away
    }
    now = Date.now();
    const old = Object.keys(ix).filter(u => now - ix[u].f >= H24);
    if(!dropped && old.length && !reached){   // nothing was due: check there's signal before letting anything go
      const r = await grab(old[0], 15000);
      if(r && r.ok) reached = true;
    }
    if(reached && !dropped) for(const u of old) if(Date.now() - ix[u].f >= H24){ await c.delete(u); delete ix[u]; }
    await flushIdx();
  }finally{ sweeping = false; }
}
self.addEventListener("message", e => { if(e.data && e.data.type === "esri-sweep") e.waitUntil(sweepEsri().catch(() => {})); });
