// Keeps the app, crown land data and map tiles you've viewed on the phone,
// so it keeps working with no cell signal. The full offline street map is
// saved separately by the page itself (Save offline map button).
const APP = "crown-app-v42";
const TILES = "crown-tiles-v1";
const SHELL = ["./", "index.html", "crown.geojson", "protected.geojson", "canoe.geojson", "deer.geojson", "gold.geojson", "manifest.json",
  "icon-192.png", "icon-512.png", "icon-180.png",
  "game.js", "vendor/leaflet.js", "vendor/leaflet.css", "vendor/pmtiles.js", "vendor/protomaps-leaflet.js",
  "vendor/images/marker-icon.png", "vendor/images/marker-icon-2x.png", "vendor/images/marker-shadow.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("crown-app-") && k !== APP).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));

// map images kept once viewed, so those areas work offline: satellite (Esri), topo (NRCan Toporama), property lines (NS map service)
const isTile = u => /arcgisonline\.com|ibasemaps-api\.arcgis\.com|static-map-tiles-api\.arcgis\.com|maps\.geogratis\.gc\.ca\/wms|nsgiwa2\.novascotia\.ca\/arcgis\/rest\/services\/PLAN\/PLAN_NSPRD_NoLabels_WM84\/MapServer\/export/.test(u);

self.addEventListener("fetch", e => {
  const url = e.request.url;
  if(e.request.method !== "GET") return;
  if(url.includes("/basemap/")) return;
  if(url.startsWith("https://ntfy.sh/")) return;            // live party sharing: never cache
  if(new URL(url).origin !== self.location.origin && !isTile(url)) return; // big offline map parts: handled by the page
  if(isTile(url)){
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(url);
      if(hit) return hit;
      try{
        const r = await fetch(e.request);
        if(r.ok || r.type === "opaque") c.put(url, r.clone());
        return r;
      }catch(err){ return new Response("", {status:504}); }
    }));
    return;
  }
  e.respondWith(fetch(e.request, {cache:"no-cache"}).then(r => {
    if(r.status === 200){ const copy = r.clone(); caches.open(APP).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch:true}).then(h => h || caches.match("index.html"))));
});
