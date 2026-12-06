// Keeps the app, crown land data and every map tile you've viewed on the phone,
// so it keeps working with no cell signal.
const APP = "crown-app-v1";
const TILES = "crown-tiles-v1";
const SHELL = ["./", "index.html", "crown.geojson", "manifest.json", "icon-192.png", "icon-512.png", "icon-180.png",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

const isTile = u => /tile\.openstreetmap\.org|arcgisonline\.com|opentopomap\.org/.test(u);

self.addEventListener("fetch", e => {
  const url = e.request.url;
  if(e.request.method !== "GET") return;
  if(isTile(url)){
    // tiles: use saved copy first, otherwise fetch and save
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
  // app files: try network for fresh data, fall back to saved copy
  e.respondWith(fetch(e.request).then(r => {
    if(r.ok){ const copy = r.clone(); caches.open(APP).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request).then(h => h || caches.match("index.html"))));
});
