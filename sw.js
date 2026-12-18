// Keeps the app, crown land data and map tiles you've viewed on the phone,
// so it keeps working with no cell signal. The full offline street map is
// saved separately by the page itself (Save offline map button).
const APP = "crown-app-v82";
const TILES = "crown-tiles-v1";
const SHELL = ["./", "index.html", "crown.geojson", "protected.geojson", "canoe.geojson", "deer.geojson", "gold.geojson", "manifest.json", "prov/index.json", "prov/canada.geojson",
  "icon-192.png", "icon-512.png", "icon-180.png", "nsprd-licence.pdf",
  "app.js", "hunt.js", "game.js", "vendor/leaflet.js", "vendor/leaflet.css", "vendor/pmtiles.js", "vendor/protomaps-leaflet.js",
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
    const r = await c.match(req);
    let ok = false;
    try{ ok = !!r && r.type !== "opaque" && wholeImage(await r.clone().arrayBuffer()); }catch(e){}
    if(!ok) await c.delete(req);
  }
}
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("crown-app-") && k !== APP).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => cleanTiles().catch(() => {}))
));

// map images kept once viewed, so those areas work offline: satellite (Esri), topo (NRCan Toporama), property lines (NS map service), hillshade and slope (NRCan)
const isTile = u => /arcgisonline\.com|ibasemaps-api\.arcgis\.com|static-map-tiles-api\.arcgis\.com|maps\.geogratis\.gc\.ca\/wms|nsgiwa2\.novascotia\.ca\/arcgis\/rest\/services\/PLAN\/PLAN_NSPRD_NoLabels_WM84\/MapServer\/export|datacube\.services\.geo\.ca\/wrapper\/ogc\/elevation-hrdem-mosaic/.test(u);

self.addEventListener("fetch", e => {
  const url = e.request.url;
  if(e.request.method !== "GET") return;
  if(url.includes("/basemap/")) return;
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
