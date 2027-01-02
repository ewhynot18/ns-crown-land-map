// Sunstone: the map app (kept out of index.html so the page can forbid inline scripts).
{
// First open: a skippable tour, then the disclaimer, once only (see the end of this file).
// Checked before anything else runs, since startup saves some settings. Anyone who has used the app before is treated as having seen it, so they aren't sent through it again.
let firstRun = false;
try{
  if(localStorage.getItem("restoredNew") === "1" && localStorage.getItem("welcomeDone") !== "1") firstRun = true;
  else if(localStorage.getItem("welcomeDone") !== "1"){
    const used = ["nsprdOk", "layers", "markers", "party", "panelTab", "deerHi", "installSnooze"].some(k => localStorage.getItem(k) != null);
    if(used) localStorage.setItem("welcomeDone", "1"); else firstRun = true;
  }
}catch(e){}
// What the person does out here (My activities). Each one switches on its own things. Anyone who used the app
// before this choice existed is a hunter, so nothing changes for them; a new phone is asked on first open.
var Modes = (() => {
  const ALL = [
    {k:"hunt",   url:"hunting",  n:"Hunting",  d:"Zones, seasons and legal hours, shooting direction, scent cones, Oh Deer! and hunting gear."},
    {k:"paddle", url:"paddling", n:"Paddling", d:"Canoe routes, portages and put-ins, rapids, dams and boat launches, and paddling and fishing gear."},
    {k:"hike",   url:"hiking",   n:"Hiking",   d:"Trails and woods roads, GPX tracks, weather and hiking gear."},
    {k:"sail",   url:"sailing",  n:"Sailing",  d:"Wind, weather, radar and sailing gear. No marine charts yet, so not for navigation."}
  ];
  const clean = a => ALL.map(m => m.k).filter(k => Array.isArray(a) && a.includes(k));
  let on = [], ask = false, preset = [];
  try{ on = clean(JSON.parse(localStorage.getItem("modes"))); }catch(e){}
  try{
    if(!on.length){
      // "modesAsk" remembers an unanswered question if the app is closed before it's answered
      if(firstRun || localStorage.getItem("modesAsk") === "1"){ ask = true; firstRun = true; localStorage.setItem("modesAsk", "1"); }
      else localStorage.setItem("modes", JSON.stringify(["hunt"]));
    }
  }catch(e){}
  if(!on.length) on = ["hunt"];
  // a shared link such as ?for=paddling ticks that box ahead of time on a new phone
  const want = new URLSearchParams(location.search).get("for");
  if(want){
    preset = ALL.filter(m => want.split(",").includes(m.url)).map(m => m.k);
    history.replaceState(null, "", location.pathname + location.hash);
  }
  const has = k => on.includes(k);
  const hunt = () => has("hunt");
  const water = () => has("hunt") || has("paddle");   // canoe lines: hunters had them already
  const paint = () => { document.body.classList.toggle("nohunt", !hunt()); document.body.classList.toggle("nowater", !water()); };
  paint();
  return {ALL, ask, preset, has, hunt, water, list: () => on.slice(),
    set(list){
      const next = clean(list); if(!next.length) return false;
      on = next; paint();
      try{ localStorage.setItem("modes", JSON.stringify(on)); localStorage.removeItem("modesAsk"); }catch(e){}
      return true;
    }};
})();
// Open where you were last, so the map doesn't visibly move from the starting view to you each time. Kept on this phone only.
let lastSpot = null;
try{ const s = JSON.parse(localStorage.getItem("lastSpot")); if(Array.isArray(s) && s.length === 2 && Number.isFinite(s[0]) && Number.isFinite(s[1]) && Math.abs(s[0]) <= 90 && Math.abs(s[1]) <= 180) lastSpot = s; }catch(e){}
const map = L.map("map", {zoomControl:false, preferCanvas:true}).setView(lastSpot || [44.38,-64.52], lastSpot ? 15 : 11);
L.control.zoom({position:"topright"}).addTo(map);
L.control.scale({imperial:false, position:"bottomleft"}).addTo(map);

// The big offline street map (OpenStreetMap data via Protomaps), cut into small 256 KB pieces so it works on any
// static host (some, like Cloudflare's free one, don't serve partial downloads); joined on the phone when saved offline
const ARCHIVES = {
  ns:   {path:"basemap/ns.pmtiles.", size:143419135, partSize:262144, parts:548, ver:"20261206", n:"Nova Scotia", bounds:[-66.45,43.35,-59.65,47.08]}
};
// Street maps for other provinces live on free static map hosts (each lists its maps in its maps.json); NS's ships with the app.
// Only these hosts are used, whatever a list says.
const MAPS_HOSTS = ["https://ns-hunting-maps.nscl-f057734a.workers.dev/", "https://ns-hunting-maps-2.nscl-f057734a.workers.dev/",
  "https://ns-hunting-maps-3.nscl-f057734a.workers.dev/"];
function addMaps(list, host){
  let added = false;
  if(!MAPS_HOSTS.includes(host)) return false;
  for(const k in list || {}){
    const A = list[k];
    if(k === "ns" || !/^[a-z]{2}$/.test(k) || !A || !/^v\/[0-9]+\/[a-z]{2}\.pmtiles\.$/.test(A.path) || !(A.parts > 0)) continue;
    if(ARCHIVES[k] && ARCHIVES[k].ver === A.ver && ARCHIVES[k].path === host + A.path) continue;
    ARCHIVES[k] = {path:host + A.path, size:+A.size, partSize:+A.partSize, parts:+A.parts, ver:String(A.ver), n:String(A.n || k), bounds:(A.bounds || []).map(Number)};
    delete bmTiles[k]; delete savedBlobs[k];
    added = true;
  }
  return added;
}
const savedBlobs = {};
async function offlineBlob(k){
  if(savedBlobs[k]) return savedBlobs[k];
  try{
    let r = await (await caches.open("crown-" + k + "-" + ARCHIVES[k].ver)).match(k + ".pmtiles");
    if(!r && k === "ns") r = await (await caches.open("crown-basemap-20261206")).match("ns.pmtiles"); // saved by the earlier version
    if(!r) for(const c of (await caches.keys()).filter(c => c.startsWith("crown-" + k + "-")).sort().reverse()){   // an older saved copy still works
      r = await (await caches.open(c)).match(k + ".pmtiles"); if(r) break;
    }
    if(r){ savedBlobs[k] = await r.blob(); return savedBlobs[k]; }
  }catch(e){}
  return null;
}
// Big maps (Ontario, Quebec, BC and others over 300 MB) are saved as their 256 KB pieces rather than joined into
// one file, so a phone never has to hold a whole map in memory. A saved copy notes which version it is, and an
// older saved copy keeps working after a newer map comes out, until the new one is saved.
const PARTED = 300e6;
async function partedSaved(k){
  try{
    const A = ARCHIVES[k], want = A ? "crown-" + k + "-" + A.ver : "";
    const list = (await caches.keys()).filter(c => c.startsWith("crown-" + k + "-")).sort().reverse();
    list.sort((a, b) => (b === want) - (a === want));
    for(const n of list){
      const c = await caches.open(n), r = await c.match(k + ".parts");
      if(r){ const meta = await r.json(); if(meta && meta.parts > 0 && meta.partSize > 0) return {c, meta}; }
    }
  }catch(e){}
  return null;
}
const mapSaved = async k => !!(await offlineBlob(k)) || !!(await partedSaved(k));
function splitSource(k){
  const A = ARCHIVES[k];
  let saved = null;   // a copy of this map saved in pieces, looked up once
  // recently used pieces stay in memory (about 12 MB), so panning around doesn't refetch them
  const pieces = new Map();
  const piece = (i, signal) => {
    if(pieces.has(i)){ const p = pieces.get(i); pieces.delete(i); pieces.set(i, p); return p; }
    const p = fetch(A.path + i, {signal}).then(r => { if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Uint8Array(b));
    p.catch(() => pieces.delete(i));
    pieces.set(i, p);
    if(pieces.size > 48) pieces.delete(pieces.keys().next().value);
    return p;
  };
  return {
    getKey: () => k + "-" + A.ver,
    async getBytes(off, len, signal){
      const blob = await offlineBlob(k);
      if(blob) return {data: await blob.slice(off, off + len).arrayBuffer()};
      if(!saved) saved = partedSaved(k);
      const S = await saved, P = S ? S.meta : A;
      const out = new Uint8Array(len); let pos = 0;
      while(pos < len){
        const o = off + pos, i = Math.floor(o / P.partSize), po = o - i * P.partSize;
        const take = Math.min(len - pos, P.partSize - po);
        let b = null;
        if(S){ const r = await S.c.match(k + ".pmtiles." + i); if(r) b = new Uint8Array(await r.arrayBuffer()); }
        if(!b){ if(S && S.meta.ver !== A.ver) throw new Error("piece missing"); b = await piece(i, signal); }
        out.set(b.subarray(po, po + take), pos);
        pos += take;
      }
      return {data: out.buffer};
    }
  };
}
// One street map made of every province's archive: each tile comes from the first archive that covers it,
// trying the ones saved on the phone first (so it works with no signal), then Nova Scotia's, then the rest.
const bmTiles = {}, bmSaved = new Set();
const bmGet = k => bmTiles[k] || (bmTiles[k] = new pmtiles.PMTiles(splitSource(k)));
function tileBox(z, x, y){
  const n = Math.pow(2, z), lon = v => v / n * 360 - 180, lat = v => Math.atan(Math.sinh(Math.PI * (1 - 2 * v / n))) * 180 / Math.PI;
  return [lon(x), lat(y + 1), lon(x + 1), lat(y)];
}
const bmArchive = {
  async getZxy(z, x, y, signal){
    const [w, s, e, n] = tileBox(z, x, y);
    const ks = Object.keys(ARCHIVES).filter(k => { const b = ARCHIVES[k].bounds; return !b || b.length !== 4 || (e > b[0] && w < b[2] && n > b[1] && s < b[3]); });
    ks.sort((a, b) => (bmSaved.has(b) ? 1 : 0) - (bmSaved.has(a) ? 1 : 0));
    for(const k of ks){
      try{ const r = await bmGet(k).getZxy(z, x, y, signal); if(r) return r; }
      catch(err){ if(signal && signal.aborted) throw err; delete bmTiles[k]; }
    }
    return undefined;
  }
};
// the other provinces' street maps known from last time, so they work with no signal (refreshed from maps.json further down)
MAPS_HOSTS.forEach((h, i) => { try{ addMaps(JSON.parse(localStorage.getItem(i ? "mapsIndex" + (i + 1) : "mapsIndex") || "{}"), h); }catch(e){} });
for(const k in ARCHIVES) mapSaved(k).then(b => { if(b) bmSaved.add(k); });
const makeStreet = () => protomapsL.leafletLayer({url: bmArchive, flavor:"light", lang:"en", maxDataZoom:14,
  attribution:'&copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> · Protomaps'});
let streetMap = makeStreet();

// Land use overlays from OpenStreetMap (mapped areas, not legal zoning)
const LANDUSE = {
  residential: {kinds:["residential"], fill:"#f59e0b", stroke:"#c27803"},
  commercial: {kinds:["commercial","retail"], fill:"#2563eb", stroke:"#2563eb"},
  industrial: {kinds:["industrial"], fill:"#7c3aed", stroke:"#7c3aed"}
};
const overlays = {};
const makeOverlay = k => { const d = LANDUSE[k];
  return protomapsL.leafletLayer({url: bmArchive, maxDataZoom:14, zIndex:5, attribution:"", labelRules:[], paintRules:[{
    dataLayer:"landuse",
    symbolizer: new protomapsL.PolygonSymbolizer({fill:d.fill, opacity:0.35, stroke:d.stroke, width:1.5}),
    filter:(z, f) => d.kinds.includes(f.props.kind)
  }]}); };
for(const k in LANDUSE) overlays[k] = makeOverlay(k);

// Trails and woods roads from OpenStreetMap, always drawn on top so they stand out
const TRAIL_KINDS = ["path","footway","track","bridleway","cycleway","steps"];
const isTrack = (z,f) => f.props.kind === "path" && f.props.kind_detail === "track";
const isFoot = (z,f) => f.props.kind === "path" && f.props.kind_detail !== "track" && TRAIL_KINDS.includes(f.props.kind_detail);
const makeTrails = () => protomapsL.leafletLayer({url: bmArchive, maxDataZoom:14, zIndex:6, attribution:"", labelRules:[], paintRules:[
  {dataLayer:"roads", minzoom:11, filter:(z,f) => isTrack(z,f) || isFoot(z,f), symbolizer:new protomapsL.LineSymbolizer({color:"rgba(255,255,255,0.9)", width:(z)=> z<14 ? 4 : 6})},
  {dataLayer:"roads", minzoom:11, filter:isTrack, symbolizer:new protomapsL.LineSymbolizer({color:"#7a3b10", width:(z)=> z<14 ? 2 : 3, dash:[7,4]})},
  {dataLayer:"roads", minzoom:11, filter:isFoot, symbolizer:new protomapsL.LineSymbolizer({color:"#d9480f", width:(z)=> z<14 ? 2 : 3, dash:[2,3], lineCap:"round"})}
]});
let trails = makeTrails();
trails.addTo(map);
// a new province's street map arrived: rebuild the street layers so tiles drawn blank before are drawn again
function rebuildStreet(){
  const swap = (old, fresh) => { const on = map.hasLayer(old); if(on){ map.removeLayer(old); fresh.addTo(map); } return fresh; };
  streetMap = swap(streetMap, makeStreet()); bases[0][1] = streetMap;
  trails = swap(trails, makeTrails());
  for(const k in LANDUSE) overlays[k] = swap(overlays[k], makeOverlay(k));
}

// Property lot lines: drawn live by the Province's own NSPRD map service when zoomed in close
// (no copy is kept in the app; areas you've looked at stay viewable offline in the tile cache)
const LOT_STYLE = encodeURIComponent(JSON.stringify([{id:0, source:{type:"mapLayer", mapLayerId:0}, drawingInfo:{renderer:{type:"simple",
  symbol:{type:"esriSFS", style:"esriSFSNull", outline:{type:"esriSLS", style:"esriSLSSolid", color:[51,65,85,255], width:1.3}}}}}]));
const LotTiles = L.TileLayer.extend({
  getTileUrl(c){
    const n = 20037508.342789244, w = 2 * n / Math.pow(2, c.z);
    const x0 = -n + c.x * w, y1 = n - c.y * w;
    // in the app's own line style
    return "https://nsgiwa2.novascotia.ca/arcgis/rest/services/PLAN/PLAN_NSPRD_NoLabels_WM84/MapServer/export?bbox=" +
      [x0, y1 - w, x0 + w, y1].map(v => v.toFixed(1)).join(",") + "&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&dynamicLayers=" + LOT_STYLE + "&f=image";
  }
});
const lots = new LotTiles("", {minZoom:14, maxZoom:20, zIndex:4, keepBuffer:1, updateWhenZooming:false, attribution:"Property lines: Service Nova Scotia (NSPRD)"});

// Canoe routes, portages and put-ins (OpenStreetMap), on for paddling and hunting
const canoeLayer = L.geoJSON(null, {interactive:false,
  style: f => f.properties.k === "portage" ? {color:"#7a3b10", weight:3, dashArray:"1 6", lineCap:"round"} : {color:"#0369a1", weight:4, opacity:0.85, dashArray:"10 6"},
  pointToLayer: (f, ll) => L.circleMarker(ll, {radius:6, color:"#fff", weight:2, fillColor:"#0369a1", fillOpacity:1})
});
const applyCanoe = () => { if(Modes.water()) canoeLayer.addTo(map); else map.removeLayer(canoeLayer); };
applyCanoe();
fetch("canoe.geojson").then(r => r.json()).then(d => canoeLayer.addData(d)).catch(() => {});

// Footpaths and hiking routes in Nova Scotia (trails.geojson). The offline street map only carries footpaths in its closest
// zoom levels, so these are drawn from the app's own file: signed hiking routes from zoom 9, every footpath from zoom 11.
const TrailTiles = L.GridLayer.extend({
  setData(data){
    this.cells = new Map();   // lines by tenth-of-a-degree square, so a tile only looks at what's near it
    for(const f of data.features){
      const route = f.properties.k === "route";
      for(const line of f.geometry.coordinates){
        let w = 180, s = 90, e = -180, n = -90;
        for(const [x, y] of line){ if(x < w) w = x; if(x > e) e = x; if(y < s) s = y; if(y > n) n = y; }
        const item = {line, route, w, s, e, n};
        for(let i = Math.floor(w * 10); i <= Math.floor(e * 10); i++) for(let j = Math.floor(s * 10); j <= Math.floor(n * 10); j++){
          const k = i + "," + j; if(!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(item);
        }
      }
    }
    this.redraw();
  },
  createTile(c){
    const size = this.getTileSize(), r = window.devicePixelRatio || 1, tile = document.createElement("canvas"), z = c.z;
    tile.width = size.x * r; tile.height = size.y * r;
    if(!this.cells || z < 9) return tile;
    const origin = c.scaleBy(size), nw = map.unproject(origin.subtract([8, 8]), z), se = map.unproject(origin.add(size).add([8, 8]), z);
    const found = new Set();
    for(let i = Math.floor(nw.lng * 10); i <= Math.floor(se.lng * 10); i++) for(let j = Math.floor(se.lat * 10); j <= Math.floor(nw.lat * 10); j++)
      for(const it of this.cells.get(i + "," + j) || []) if((z >= 11 || it.route) && it.e >= nw.lng && it.w <= se.lng && it.n >= se.lat && it.s <= nw.lat) found.add(it);
    if(!found.size) return tile;
    const g = tile.getContext("2d"), path = new Path2D();
    for(const it of found) it.line.forEach(([x, y], i) => { const p = map.project([y, x], z); path[i ? "lineTo" : "moveTo"](p.x - origin.x, p.y - origin.y); });
    g.scale(r, r); g.lineJoin = g.lineCap = "round";
    // the same look as the street map's own footpaths
    g.strokeStyle = "rgba(255,255,255,0.9)"; g.lineWidth = z < 11 ? 3 : z < 14 ? 4 : 6; g.stroke(path);
    g.strokeStyle = "#d9480f"; g.lineWidth = z < 11 ? 1.5 : z < 14 ? 2 : 3; g.setLineDash([2, 3]); g.stroke(path);
    return tile;
  }
});
const nsTrails = new TrailTiles({zIndex:7, maxZoom:20, keepBuffer:1, updateWhenZooming:false}).addTo(map);
fetch("trails.geojson").then(r => r.json()).then(d => nsTrails.setData(d)).catch(() => {});

// Rapids, falls, dams and boat launches (paddle.geojson): dots you can tap, from zoom 11. Only those in view are drawn.
const WATER = {rapids:{n:"Rapids", c:"#0891b2", g:"\u2248"}, falls:{n:"Falls", c:"#1d4ed8", g:"\u2193"}, dam:{n:"Dam", c:"#374151", g:"\u25ae"}, launch:{n:"Boat launch", c:"#7c3aed", g:"\u25b2"}};
const waterLayer = L.layerGroup();
let waterPts = [];
function openWater(e, p, ll){
  if(window.NSHunt && NSHunt.onMapClick && NSHunt.onMapClick(e)) return;   // measuring
  const t = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const from = p.s === "osm" ? "OpenStreetMap" : p.s === "hrm" ? "Halifax Regional Municipality" : "the Province of Nova Scotia\u2019s topographic map";
  L.popup({maxWidth:260}).setLatLng(ll).setContent("<b>" + WATER[p.k].n + "</b>" + (p.n ? "<br>" + t(p.n) : "") + "<br><small>From " + from + ".</small>" +
    '<div style="margin-top:6px;color:#92400e">' + (p.k === "launch" ? "Some launches may be private. Check on site." : "Not checked on the water. Scout before you get close.") + "</div>").openOn(map);
}
function drawWater(){
  waterLayer.clearLayers();
  if(!map.hasLayer(waterLayer) || map.getZoom() < 11) return;
  const view = map.getBounds().pad(0.2);
  for(const f of waterPts){
    const ll = L.latLng(f.geometry.coordinates[1], f.geometry.coordinates[0]), w = WATER[f.properties.k];
    if(!w || !view.contains(ll)) continue;
    L.marker(ll, {keyboard:false, zIndexOffset:-500, icon:L.divIcon({className:"", iconSize:[18, 18], iconAnchor:[9, 9], html:'<span class="wdot" style="background:' + w.c + '">' + w.g + "</span>"})})
      .on("click", e => openWater(e, f.properties, ll)).addTo(waterLayer);
  }
}
waterLayer.on("add", () => setTimeout(drawWater, 0));
map.on("moveend", drawWater);
fetch("paddle.geojson").then(r => r.json()).then(d => { waterPts = d.features; drawWater(); }).catch(() => {});

// a map image that failed to load (weak signal) gets one more try a few seconds later, instead of staying blank
L.TileLayer.addInitHook(function(){
  this.on("tileerror", e => {
    const t = e.tile;
    if(!t || t.dataset.retried) return;
    t.dataset.retried = "1";
    setTimeout(() => { const s = t.src; if(s) t.src = s + (s.includes("?") ? "&" : "?") + "retry=1"; }, 3000);
  });
});
const ESRI_KEY = "AAPTaiIlMzl654UBelOgd6yoA3w..XcL17wGFCbnGv0jMxWo8CaBTGrwqawjd5VY96EZll1FIKKqwsVDXS6Gk85cdcDTw0_1P6es_lAI3CEdOLteGvmQ8Rf2ERapPtAAannJCxeOsGXf1LjhL8nxfIIkylLMvmp99t6K6BqngIY6ewSzqRXuqkRWE1HdN5shZtzoDtpDgg4GmKrOciA9t1tdI6z1JqJKhX1-0gAa1HfsWwu2zcaBbr-thmKrppnx-QYqSQ-zskB2-qy0Wlg..AT1_fhcNAekE";   // ArcGIS Location Platform API key (referrer-restricted); see README
const bases = [
  ["Street", streetMap],
  ["Satellite", L.layerGroup(ESRI_KEY ? [
    // ArcGIS Location Platform (free tier, commercial use allowed, pay-as-you-go off so it can't bill).
    // Esri's terms ask for "Powered by Esri" and the imagery's data sources on the map.
    L.tileLayer("https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=" + ESRI_KEY, {maxZoom:19,
      attribution:'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> · Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community'}),
    L.tileLayer("https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/arcgis/imagery/labels/static/tile/{z}/{y}/{x}?token=" + ESRI_KEY, {maxZoom:19, tileSize:512, zoomOffset:-1})
  ] : [])],   // no key, no satellite: Esri's keyless public tiles are for non-commercial use only
  // Natural Resources Canada topographic maps (Toporama, from CanVec): Open Government Licence – Canada
  ["Topo", L.tileLayer.wms("https://maps.geogratis.gc.ca/wms/toporama_en", {layers:"WMS-Toporama", format:"image/png", version:"1.1.1", maxZoom:18, maxNativeZoom:16, keepBuffer:1, updateWhenZooming:false,
    attribution:'Topo: <a href="https://open.canada.ca/en/open-government-licence-canada">Natural Resources Canada</a>'})]
];
let baseIdx = 0;
try{ baseIdx = Math.max(0, Math.min(2, +localStorage.getItem("base") || 0)); }catch(e){}

// Offline: each province or territory has its own button that downloads it (street map plus that province's crown land
// and protected areas) and shows where the download stands, and another that removes it from the phone
const dlBtn = document.getElementById("dl"), dlText = document.getElementById("dlText");
let offlineSet = ["ns"];   // the areas kept for offline use (part of a backup code)
try{ const v = JSON.parse(localStorage.getItem("offlineSet") || "null"); if(Array.isArray(v)) offlineSet = v.filter(k => typeof k === "string" && /^[a-z]{2}$/.test(k)); }catch(e){}
const saveOfflineSet = () => { try{ localStorage.setItem("offlineSet", JSON.stringify(offlineSet)); }catch(e){} };
// when each province was last downloaded to this phone, shown in the Offline sheet
let offSavedAt = {};
try{ offSavedAt = JSON.parse(localStorage.getItem("offSavedAt") || "{}") || {}; }catch(e){}
const markSaved = k => { offSavedAt[k] = Date.now(); try{ localStorage.setItem("offSavedAt", JSON.stringify(offSavedAt)); }catch(e){} };
// downloads go one at a time: each area's place in line, progress or failure, and what's on the phone for each
const offSt = {}, offWhy = {}, offInfo = {}, offQueue = [], offRemoving = new Set();
let offNow = null, offBatch = {total:0, got:0, ok:[]}, offDone = "", offFree = "", offArm = null, offArmTimer = 0;
const offName = k => (ARCHIVES[k] && ARCHIVES[k].n) || (typeof PROV_NAMES !== "undefined" && PROV_NAMES[k]) || k.toUpperCase();
const isMapCache = (k, c) => c.startsWith("crown-" + k + "-") || (k === "ns" && c === "crown-basemap-20261206");
async function regionSaved(k){
  if(ARCHIVES[k] && !(await mapSaved(k))) return false;
  if(k !== "ns" && provIndex && provIndex.provinces[k] && !(await provPackSaved(k))) return false;
  return !!(ARCHIVES[k] || (provIndex && provIndex.provinces[k]));
}
// anything of this area's on the phone, whole or not: what its remove button clears
// (Nova Scotia's crown land comes with the app, so only its street map counts)
async function regionStored(k){
  try{
    for(const c of await caches.keys()) if(isMapCache(k, c) && (await (await caches.open(c)).keys()).length) return true;
    if(k !== "ns") return (await (await caches.open("crown-prov")).keys()).some(q => q.url.includes("/prov/" + k + "/"));
  }catch(e){}
  return false;
}
// the Offline tab shows a tick when what you've downloaded is all still there
async function showSaved(){
  if(offNow) return;   // the tab is showing the download's progress
  // a download that failed with no saved copy behind it takes the tick away
  let any = false, all = !Object.keys(offSt).some(k => offSt[k] === "fail" && !(offInfo[k] && offInfo[k].saved));
  for(const k of new Set(["ns", ...offlineSet, ...Object.keys(offSavedAt)])){
    if(await regionSaved(k)) any = true; else if(offSavedAt[k]) all = false;
  }
  if(offNow) return;
  dlText.textContent = any && all ? "Offline ✓" : "Offline";
  dlBtn.classList.toggle("done", any && all);
}
showSaved();
// a fresh download of a map already on the phone: the time it started is kept until it finishes, so Retry carries on
// from the pieces already fetched again rather than starting over
const freshSince = k => {
  let m = {}; try{ m = JSON.parse(localStorage.getItem("offFresh") || "{}") || {}; }catch(e){}
  if(!m[k]){ m[k] = Date.now(); try{ localStorage.setItem("offFresh", JSON.stringify(m)); }catch(e){} }
  return m[k];
};
const freshDone = k => { try{ const m = JSON.parse(localStorage.getItem("offFresh") || "{}") || {}; delete m[k]; localStorage.setItem("offFresh", JSON.stringify(m)); }catch(e){} };
// fresh: download it again even if a copy is saved (the saved copy keeps working until the new one is complete)
async function saveArchive(k, onBytes, fresh, signal){
  const A = ARCHIVES[k];
  if(!fresh && await offlineBlob(k)) return;
  const name = "crown-" + k + "-" + A.ver;
  const parted = A.size > PARTED, cache = await caches.open(name);
  if(parted && !fresh && await cache.match(k + ".parts")) return;
  const since = fresh ? freshSince(k) : 0;
  // several pieces at a time; a big map keeps each piece as it comes, so a broken save picks up where it stopped
  const pieces = parted ? null : new Array(A.parts); let next = 0, failed = null;
  const stopped = () => failed || (signal && signal.aborted);
  const worker = async () => {
    while(next < A.parts && !stopped()){
      const i = next++;
      if(parted){ const had = await cache.match(k + ".pmtiles." + i); if(had && +(had.headers.get("X-Saved-At") || 0) >= since){ onBytes(+(had.headers.get("Content-Length") || A.partSize)); continue; } }
      let tries = 0;
      for(;;){
        try{
          const r = await fetch(A.path + i, {cache:"no-store", signal});
          if(!r.ok) throw new Error("HTTP " + r.status);
          const b = await r.blob();
          if(b.size !== Math.min(A.partSize, A.size - i * A.partSize)) throw new Error("short piece");
          if(parted) await cache.put(k + ".pmtiles." + i, new Response(b, {headers:{"Content-Type":"application/octet-stream", "Content-Length":String(b.size), "X-Saved-At":String(Date.now())}}));
          else pieces[i] = b;
          onBytes(b.size); break;
        }catch(err){ if(stopped()) return; if(++tries >= 3) throw new Error("map piece " + i + ": " + (err && err.message || err)); await new Promise(res => setTimeout(res, 1500 * tries)); }
      }
    }
  };
  // every worker has finished before this returns or fails, so nothing is still writing afterwards
  await Promise.all(Array.from({length:6}, () => worker().catch(e => { failed = failed || e; })));
  if(failed) throw failed;
  if(signal && signal.aborted) throw new Error("stopped");
  if(parted){
    await cache.put(k + ".parts", new Response(JSON.stringify({ver:A.ver, size:A.size, partSize:A.partSize, parts:A.parts}), {headers:{"Content-Type":"application/json"}}));
  }else{
    const blob = new Blob(pieces);
    if(blob.size !== A.size) throw new Error("size mismatch");
    try{ await cache.put(k + ".pmtiles", new Response(blob, {headers:{"Content-Type":"application/octet-stream"}})); }
    catch(err){ throw new Error("storing the map: " + (err && (err.name || err.message) || err)); }
  }
  // older copies of this province's map aren't needed once the new one is saved
  for(const c of await caches.keys()) if(c !== name && isMapCache(k, c)) await caches.delete(c);
  freshDone(k);
  delete savedBlobs[k]; delete bmTiles[k]; bmSaved.add(k);
}
// Nova Scotia's crown land, protected areas and other layers come with the app; saving NS fetches the newest copies
// (the app's service worker keeps what it fetches)
const NS_DATA = ["crown.geojson", "protected.geojson", "deer.geojson", "gold.geojson", "canoe.geojson", "trails.geojson", "paddle.geojson", "prov/index.json", "prov/canada.geojson"];
let nsDataSize = 27e6;
async function refreshNsData(onBytes, signal){
  for(const f of NS_DATA){
    let tries = 0;
    for(;;){
      try{
        const r = await fetch(f, {cache:"no-cache", signal});
        if(!r.ok) throw new Error("HTTP " + r.status);
        onBytes((await r.blob()).size); break;
      }catch(err){ if((signal && signal.aborted) || ++tries >= 3) throw new Error(f + ": " + (err && err.message || err)); await new Promise(res => setTimeout(res, 1500 * tries)); }
    }
  }
}
// a province's pack file, downloaded again and kept in place of the older copy
async function provRefresh(c, name, built, signal){
  const url = "prov/" + c + "/" + name + ".geojson", key = new URL(url + "?v=" + built, location.href).href;
  const net = await fetch(url, {cache:"no-cache", signal});
  if(!net.ok) throw new Error("HTTP " + net.status);
  const b = await net.blob(), cache = await caches.open("crown-prov");
  await cache.put(key, new Response(b, {headers:{"Content-Type":"application/geo+json"}}));
  for(const q of await cache.keys()) if(q.url !== key && q.url.split("?")[0] === key.split("?")[0]) await cache.delete(q);
  return b.size;
}
async function removeRegion(k){
  for(const c of await caches.keys()) if(isMapCache(k, c)) await caches.delete(c);
  delete savedBlobs[k]; bmSaved.delete(k); delete bmTiles[k];
  freshDone(k);
  if(k !== "ns"){   // Nova Scotia's layers are part of the app and stay
    if(provBusy[k]) await provBusy[k];
    await provPackDelete(k);
    if(provData[k]) unloadProvince(k);
  }
  delete offSavedAt[k]; try{ localStorage.setItem("offSavedAt", JSON.stringify(offSavedAt)); }catch(e){}
}
const savedWhen = t => { const d = new Date(t), today = new Date().toDateString() === d.toDateString();
  return (today ? "today" : d.toLocaleDateString([], {month:"short", day:"numeric"})) + " at " + d.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}); };

const offMapSize = k => ARCHIVES[k] ? ARCHIVES[k].size : 0;
const offDataSize = k => k === "ns" ? nsDataSize : packSize(k);
const offSize = k => offMapSize(k) + offDataSize(k) || 1;
const offActive = k => (offNow && offNow.k === k) || offQueue.includes(k);
const offOpen = () => sheet.dataset.mode === "offline" && !sheet.hidden;
const offKeys = () => {
  const here = last ? provinceAt(last[0], last[1]) : null;
  return [...new Set(Object.keys(ARCHIVES).concat(provIndex ? Object.keys(provIndex.provinces) : []))]
    .sort((a, b) => (a === "ns" ? -1 : b === "ns" ? 1 : 0) || (a === here ? -1 : b === here ? 1 : 0) || offName(a).localeCompare(offName(b)));
};
async function offCheck(k){ offInfo[k] = {saved: await regionSaved(k), stored: await regionStored(k)}; }
async function offSpace(){
  try{ if(navigator.storage && navigator.storage.estimate){ const e = await navigator.storage.estimate(); if(e.quota) offFree = mbText(Math.max(0, e.quota - (e.usage || 0))); } }catch(e){}
}

function offStart(k){
  if(offActive(k) || offRemoving.has(k)) return;
  if(!offNow && !offQueue.length){ offBatch = {total:0, got:0, ok:[]}; offDone = ""; }
  delete offWhy[k];
  offSt[k] = "wait"; offBatch.total += offSize(k); offQueue.push(k);
  offPump();
  offDraw();
}
// stop a download, or take an area out of the line
function offStop(k){
  const i = offQueue.indexOf(k);
  if(i >= 0){ offQueue.splice(i, 1); delete offSt[k]; offBatch.total -= offSize(k); offProgress(); offDraw(); }
  else if(offNow && offNow.k === k) offNow.ctl.abort();
}
async function offPump(){
  if(offNow || !offQueue.length) return;
  const k = offQueue.shift(), ctl = new AbortController(), size = offSize(k);
  offNow = {k, ctl};
  let got = 0;
  const add = b => { got += b; offBatch.got += b; offSt[k] = Math.min(99, Math.round(got / size * 100)); offProgress(); };
  offSt[k] = 0; offDraw(); offProgress();
  if(navigator.storage && navigator.storage.persist) try{ await navigator.storage.persist(); }catch(e){}
  try{
    // downloaded again even if a copy is saved, to get the newest one
    if(k === "ns") await refreshNsData(add, ctl.signal);
    else if(provIndex && provIndex.provinces[k]){
      const P = provIndex.provinces[k];
      for(const n of Object.keys(P.files)) add(await provRefresh(k, n, P.built + "-" + P.files[n], ctl.signal));
    }
    if(ARCHIVES[k]) await saveArchive(k, add, true, ctl.signal);
    delete offSt[k]; markSaved(k); offBatch.ok.push(k);
    if(!offlineSet.includes(k)){ offlineSet.push(k); saveOfflineSet(); }
    offBatch.got += Math.max(0, size - got);
  }catch(e){
    if(ctl.signal.aborted){ delete offSt[k]; offBatch.total -= size; offBatch.got -= got; }
    else{
      console.warn("offline save", k, e);
      offSt[k] = "fail"; offWhy[k] = String(e && e.message || e).slice(0, 60);
      offBatch.got += Math.max(0, size - got);   // the rest of the line still gets its turn
    }
  }
  await offCheck(k); await offSpace();
  offNow = null;
  if(offQueue.length){ offPump(); return; }
  const names = l => l.map(offName).join(", "), ok = offBatch.ok, bad = Object.keys(offSt).filter(x => offSt[x] === "fail");
  offDone = (ok.length ? "Done. " + names(ok) + (ok.length === 1 ? " is" : " are") + " saved on this phone and work" + (ok.length === 1 ? "s" : "") + " with no signal." : "") +
    (bad.length ? (ok.length ? " " : "") + "Couldn't finish " + names(bad) + ". Check your signal and try again. What's done so far is kept." : "");
  offDraw();
  showSaved();
}
async function offRemove(k){
  if(offActive(k) || offRemoving.has(k)) return;
  offRemoving.add(k); offDone = "";
  try{
    await removeRegion(k);
    delete offSt[k]; delete offWhy[k];
    offlineSet = offlineSet.filter(x => x !== k); saveOfflineSet();
    await offCheck(k); await offSpace();
  }finally{ offRemoving.delete(k); }
  offDraw();
  showSaved();
}
// Remove and Update take a second tap, so a stray one can't delete a map or start a big download
function offDisarm(){ clearTimeout(offArmTimer); offArm = null; }
function offAsk(k, what){
  offDisarm(); offArm = {k, what};
  offArmTimer = setTimeout(() => { offArm = null; offDraw(); }, 6000);
  offDraw();
}

// one area's line under its name
function offText(k){
  const I = offInfo[k] || {}, st = offSt[k];
  if(offArm && offArm.k === k) return offArm.what === "rm" ? "Tap Remove? to take it off this phone. Getting it back needs signal."
    : "Tap Update? to download the newest copy (" + mbText(offSize(k)) + "). The saved one works until it's in.";
  if(st === "wait") return "Waiting to download… Tap the clock to cancel.";
  if(typeof st === "number") return "Downloading " + st + "%… Tap the square to stop.";
  if(st === "fail") return "Couldn't finish" + (offWhy[k] ? " (" + offWhy[k] + ")" : "") + ". Tap the red arrow to try again." + (I.saved ? " The saved copy still works." : "");
  const parts = [offMapSize(k) ? "street map " + mbText(offMapSize(k)) : "no street map yet"];
  if(k === "ns" && !I.saved) parts.push("crown land comes with the app");
  else if(offDataSize(k)) parts.push("crown land and protected areas " + mbText(offDataSize(k)));
  return (I.saved ? "Saved ✓" + (offSavedAt[k] ? " " + savedWhen(offSavedAt[k]) : "") : I.stored ? "Partly on this phone" : "Not downloaded") + " · " + parts.join(" · ");
}
const offIcon = d => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
function offButtons(k){
  const I = offInfo[k] || {}, st = offSt[k], n = offName(k), armed = offArm && offArm.k === k ? offArm.what : "";
  const btn = (cls, label, inner, extra) => '<button class="ofb ' + cls + '" data-dl="' + esc(k) + '" aria-label="' + esc(label) + '"' + (extra || "") + '>' + inner + '</button>';
  const dl = st === "wait" ? btn("wait", n + " is waiting to download. Cancel", offIcon("M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"))
    : typeof st === "number" ? btn("busy", "Stop downloading " + n, "<span></span>", ' style="--p:' + st + '"')
    : st === "fail" ? btn("fail", "Try " + n + " again", offIcon("M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5"))
    : armed === "up" ? btn("saved sure", "Download the newest copy of " + n, "Update?")
    : I.saved ? btn("saved", n + " is downloaded. Get the newest copy", offIcon("M5 13l4 4L19 7"))
    : btn("", "Download " + n, offIcon("M12 4v11M7 11l5 5 5-5M5 20h14"));
  const rm = !I.stored || offActive(k) ? "" : '<button class="ofx' + (armed === "rm" ? " sure" : "") + '" data-rm="' + esc(k) + '" aria-label="' + esc("Remove " + n + " from this phone") + '">' +
    (armed === "rm" ? "Remove?" : offIcon("M4 7h16M10 11v6M14 11v6M9 7V4h6v3M6 7l1 13h10l1-13")) + '</button>';
  return rm + dl;
}
const offMessage = () => {
  if(!offNow) return offDone;
  const n = offQueue.length + 1, p = Math.min(99, Math.round(offBatch.got / (offBatch.total || 1) * 100));
  return "Downloading " + (n === 1 ? offName(offNow.k) : n + " areas") + ": " + p + "% of " + mbText(offBatch.total) + ". You can keep using the map.";
};
// a download moved along: update its ring and words without redrawing the sheet
function offProgress(){
  if(!offNow) return;
  dlText.textContent = "Saving " + Math.min(99, Math.round(offBatch.got / (offBatch.total || 1) * 100)) + "%";
  if(!offOpen()) return;
  const k = offNow.k, t = sheet.querySelector('small[data-st="' + k + '"]'), b = sheet.querySelector('button[data-dl="' + k + '"]'), m = sheet.querySelector("#offMsg");
  if(t && !(offArm && offArm.k === k)) t.textContent = offText(k);
  if(b && typeof offSt[k] === "number") b.style.setProperty("--p", offSt[k]);
  if(m){ m.hidden = false; m.textContent = offMessage(); }
}
function offDraw(){
  if(!offOpen()) return;
  const here = last ? provinceAt(last[0], last[1]) : null;
  const rows = offKeys().filter(k => offInfo[k]).map(k => {
    const cls = offArm && offArm.k === k ? "" : offSt[k] === "fail" ? "bad" : offInfo[k].saved && offSt[k] === undefined ? "ok" : "";
    return '<li><span class="nm">' + esc(offName(k)) + (k === here ? " (you're here)" : "") +
      '<small data-st="' + esc(k) + '" class="' + cls + '">' + esc(offText(k)) + '</small></span>' + offButtons(k) + '</li>';
  }).join("");
  const iosTab = /iphone|ipad|ipod/i.test(navigator.userAgent) && !(matchMedia("(display-mode: standalone)").matches || navigator.standalone === true);
  const msg = offMessage();
  sheet.innerHTML = '<h2>Offline maps <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
    '<p class="note">Download the areas you need, so their street map, crown land and protected areas work with no signal. A green tick means it\u2019s on this phone: tap it to get the newest copy.</p>' +
    '<p class="note offmsg" id="offMsg"' + (msg ? "" : " hidden") + '>' + esc(msg) + '</p>' +
    '<ul class="plist">' + rows + '</ul>' +
    '<p class="note">Best on Wi-Fi.' + (offFree ? " Free space on this phone for the app: about " + offFree + "." : "") + '</p>' +
    (iosTab ? '<p class="note">On iPhone, add the app to your Home Screen first, so iOS doesn\u2019t clear saved maps.</p>' : '');
  sheet.querySelector("#shClose").onclick = closeSheet;
  sheet.querySelectorAll("button[data-dl]").forEach(b => b.onclick = () => {
    const k = b.dataset.dl, st = offSt[k];
    if(st === "wait" || typeof st === "number"){ offStop(k); return; }
    if(st !== "fail" && offInfo[k].saved && !(offArm && offArm.k === k && offArm.what === "up")){ offAsk(k, "up"); return; }
    offDisarm(); offStart(k);
  });
  sheet.querySelectorAll("button[data-rm]").forEach(b => b.onclick = () => {
    const k = b.dataset.rm;
    if(!(offArm && offArm.k === k && offArm.what === "rm")){ offAsk(k, "rm"); return; }
    offDisarm(); b.disabled = true; offRemove(k);
  });
}
async function openOffline(){
  if(typeof setPanel === "function") setPanel("");
  draft = null; sheet.dataset.mode = "offline"; sheet.hidden = false;
  offDisarm(); if(!offNow) offDone = "";
  sheet.innerHTML = '<h2>Offline maps <button id="shClose" class="xbtn" aria-label="Close">×</button></h2><p class="note">Checking what\u2019s on this phone…</p>';
  sheet.querySelector("#shClose").onclick = closeSheet;
  if(navigator.onLine){   // Nova Scotia's layers come with the app: ask the server their size
    try{
      const sizes = await Promise.race([Promise.all(NS_DATA.map(f => fetch(f, {method:"HEAD", cache:"no-cache"}).then(r => +(r.headers.get("Content-Length") || 0)).catch(() => 0))),
        new Promise(res => setTimeout(() => res([0]), 1500))]);
      if(sizes.every(n => n > 0)) nsDataSize = sizes.reduce((t, n) => t + n, 0);
    }catch(e){}
  }
  for(const k of offKeys()) await offCheck(k);
  await offSpace();
  offDraw();
}
dlBtn.onclick = () => openOffline();

const segBtns = [...document.querySelectorAll("#seg button")];
function setBase(i){
  map.removeLayer(bases[baseIdx][1]);
  baseIdx = i;
  bases[i][1].addTo(map);
  segBtns.forEach((b, k) => b.classList.toggle("active", k === i));
  try{ localStorage.setItem("base", i); }catch(e){}
}
bases[baseIdx][1].addTo(map);
setBase(baseIdx);
segBtns.forEach(b => b.onclick = () => setBase(+b.dataset.i));

const statusEl = document.getElementById("status");
statusEl.addEventListener("click", () => statusEl.classList.toggle("expanded"));
function setStatus(on, title, sub){
  if(Modes.hunt() && typeof deerZoneAt === "function" && statusPoint){ const z = deerZoneAt(statusPoint[0], statusPoint[1]); if(z) sub += " · Deer zone " + z; }
  const wasOpen = statusEl.classList.contains("expanded");
  statusEl.className = "status" + (on === "prot" ? " prot" : on === "ok" ? " okst" : on ? " on" : "") + (wasOpen ? " expanded" : "");
  statusEl.innerHTML = "";
  const b = document.createElement("b"); b.textContent = title;
  const s = document.createElement("small"); s.textContent = sub;
  statusEl.append(b, s);
}
const netEl = document.getElementById("net");
function showNet(){ netEl.textContent = navigator.onLine ? "" : "No signal: GPS, crown land and the saved Street map still work. Satellite and Topo only show areas you've viewed before."; }
addEventListener("online", showNet); addEventListener("offline", showNet); showNet();

// Layer toggles
let layerOn = {crown:true, lots:true, deer:true, wind:false, gdist:true, gocc:true, gtail:true, amo:true, wild:true, park:true, wma:true, fn:true, trust:true, residential:false, commercial:false, industrial:false, water:false};
try{ Object.assign(layerOn, JSON.parse(localStorage.getItem("layers") || "{}")); }catch(e){}
// A few layers start on or off depending on the ticked activities, until the person sets them by hand
const MODE_DEF = {water: () => Modes.has("paddle"), gdist: Modes.hunt, gocc: Modes.hunt, gtail: Modes.hunt};
let handSet = {};
try{
  const h = JSON.parse(localStorage.getItem("layersSet"));
  if(h) handSet = h;
  else {   // first run of this version: whatever differs from the old defaults was chosen by hand
    const saved = JSON.parse(localStorage.getItem("layers") || "{}"), was = {gdist:true, gocc:true, gtail:true};
    for(const k in was) if(k in saved && saved[k] !== was[k]) handSet[k] = true;
    localStorage.setItem("layersSet", JSON.stringify(handSet));
  }
}catch(e){}
function modeDefaults(){ for(const k in MODE_DEF) if(!handSet[k]) layerOn[k] = MODE_DEF[k](); }
modeDefaults();
// hunting layers stay off the map without Hunting, whatever their saved setting
const layerAllowed = k => (k === "deer" || k === "scent") ? Modes.hunt() : k === "water" ? Modes.water() : true;
// The Province's NSPRD licence: people must accept its disclaimer before the property lines service is turned on,
// and the app links to the licence (the copy GeoNOVA sent, kept offline, plus the Province's own copy)
const NSPRD_LICENCE = "nsprd-licence.pdf";
const NSPRD_LICENCE_PROV = "https://nsgiwa.novascotia.ca/documents/licenses/MapService/Restricted%20Map%20Services%20License%20-%20NSPRD%20v1.pdf";
let nsprdOk = false;
try{ nsprdOk = localStorage.getItem("nsprdOk") === "1"; }catch(e){}
// the Province's disclaimer, word for word (used by the first-open disclaimer and the property lines pop-up)
const NSPRD_TEXT =
  '<p>\u201cThe Province of Nova Scotia makes no representations, expressed or implied, as to the accuracy, completeness and timeliness of the information, maps and other data, including PID numbers or property boundaries, which are displayed in this map that is presented in this application.</p>' +
  '<p>The map is provided on the understanding that it is not guaranteed to be correct or complete or current, is subject to change, and conclusions drawn or decisions made, based on an interpretation of the data, are the responsibility of the user.</p>' +
  '<p>By continuing to use this application, you agree to the terms of this disclaimer.\u201d</p>' +
  '<p class="nsprdsmall">Contains information obtained under license from the Province of Nova Scotia which is provided without warranty or liability for errors or omissions. ' +
  '<a href="' + NSPRD_LICENCE + '" target="_blank" rel="noopener">Read the licence</a> (<a href="' + NSPRD_LICENCE_PROV + '" target="_blank" rel="noopener noreferrer">Province\u2019s copy</a>).</p>';
// agree: property lines can show. Not now: the layer is switched off, and switching it back on asks again.
function nsprdAnswer(ok){
  if(ok){ nsprdOk = true; try{ localStorage.setItem("nsprdOk", "1"); }catch(e){} }
  else{
    layerOn.lots = false;
    try{ localStorage.setItem("layers", JSON.stringify(layerOn)); }catch(e){}
    const cb = document.querySelector('#layers input[data-k="lots"]'); if(cb) cb.checked = false;
  }
  applyLayer("lots");
}
function askNsprd(){
  if(document.getElementById("nsprdBox")) return;
  const box = document.createElement("div");
  box.id = "nsprdBox"; box.className = "nsprd";
  box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "nsprdTitle");
  box.innerHTML = '<div class="nsprdcard"><b id="nsprdTitle">Property lines: please read first</b>' + NSPRD_TEXT +
    '<div class="nsprdbtns"><button class="no">Not now</button><button class="go">I agree, show property lines</button></div></div>';
  const done = ok => { box.remove(); nsprdAnswer(ok); };
  box.querySelector(".go").onclick = () => done(true);
  box.querySelector(".no").onclick = () => done(false);
  document.body.appendChild(box);
  box.querySelector(".go").focus();
}
// other provinces' layers, filled in when a province is loaded (see "Other provinces" below)
const provGroups = {};
function provApply(k){ if(provGroups[k]){ if(layerOn[k] && layerAllowed(k)) provGroups[k].addTo(map); else map.removeLayer(provGroups[k]); } }
function applyLayer(k){
  if(window.NSHunt && NSHunt.applyLayer && NSHunt.applyLayer(k)) return;   // hillshade and slope (hunt.js)
  provApply(k);
  if(k === "lots" && layerOn.lots && !nsprdOk){ map.removeLayer(lots); if(!firstRun) askNsprd(); return; }
  if(k === "wind"){ if(typeof windLayer !== "undefined" && windLayer) windLayer.set(layerOn.wind); return; }
  const lyr = k === "water" ? waterLayer : k === "crown" ? crownLayer : k === "lots" ? lots : k === "deer" ? deerLayer : (goldLayers && goldLayers[k]) ? goldLayers[k] : (overlays[k] || protLayers[k]);
  if(!lyr) return;
  if(layerOn[k] && layerAllowed(k)) lyr.addTo(map); else map.removeLayer(lyr);
}
document.querySelectorAll("#layers input").forEach(cb => {
  const k = cb.dataset.k;
  cb.checked = layerOn[k];
  cb.onchange = () => {
    layerOn[k] = cb.checked;
    if(k in MODE_DEF){ handSet[k] = true; try{ localStorage.setItem("layersSet", JSON.stringify(handSet)); }catch(e){} }
    try{ localStorage.setItem("layers", JSON.stringify(layerOn)); }catch(e){}
    applyLayer(k);
  };
});
["lots","residential","commercial","industrial","water"].forEach(applyLayer);
setTimeout(() => applyLayer("wind"), 0);
const layBody = document.getElementById("layBody"), layToggle = document.getElementById("layToggle");
const legBody = document.getElementById("legBody"), legToggle = document.getElementById("legToggle");
const layersEl = document.getElementById("layers"), layBtn = document.getElementById("layBtn");
let panel = "", lastTab = "layers";
try{ lastTab = localStorage.getItem("panelTab") || "layers"; }catch(e){}
function showLay(){
  layersEl.hidden = !panel;
  layBody.hidden = panel !== "layers"; legBody.hidden = panel !== "legend";
  layToggle.classList.toggle("open", panel === "layers"); legToggle.classList.toggle("open", panel === "legend");
  layBtn.classList.toggle("open", !!panel);
}
function setPanel(p){ panel = p; if(p){ lastTab = p; try{ localStorage.setItem("panelTab", p); }catch(e){} } showLay(); }
layBtn.onclick = () => { document.getElementById("sheet").hidden = true; setPanel(panel ? "" : lastTab); };
layToggle.onclick = () => setPanel("layers");
legToggle.onclick = () => setPanel("legend");
document.getElementById("layClose").onclick = () => setPanel("");
document.getElementById("reloadApp").onclick = () => location.reload();
showLay();

// Deer management zones (Province of NS), stored on the phone
const deerLayer = L.layerGroup(), deerAreas = [], deerByZone = {};
let deerHi = null, deerHiZone = null;
function clearDeerHi(){ if(deerHi){ deerLayer.removeLayer(deerHi); deerHi = null; deerHiZone = null; } }
function highlightZone(z){
  if(deerHiZone === z){ clearDeerHi(); return; }
  clearDeerHi();
  deerHiZone = z;
  deerHi = L.geoJSON({type:"FeatureCollection", features:deerByZone[z] || []}, {interactive:false,
    style:{color:"#b91c1c", weight:4, fillColor:"#ef4444", fillOpacity:0.28}}).addTo(deerLayer);
  deerHi.bringToBack();
}
fetch("deer.geojson").then(r => r.json()).then(data => {
  const casing = L.geoJSON(data, {interactive:false, style:{color:"#ffffff", weight:6, opacity:0.8, fill:false}});
  const border = L.geoJSON(data, {interactive:false, style:{color:"#b91c1c", weight:3, dashArray:"10 5", fill:false}});
  casing.addTo(deerLayer); border.addTo(deerLayer);
  const best = {};
  for(const f of data.features){
    (deerByZone[f.properties.z] = deerByZone[f.properties.z] || []).push(f);
    const bb = bboxOf(f.geometry);
    deerAreas.push({f, bb});
    const area = (bb[2]-bb[0]) * (bb[3]-bb[1]);
    if(!best[f.properties.z] || area > best[f.properties.z].area) best[f.properties.z] = {f, bb, area};
  }
  for(const z in best){
    const {f, bb} = best[z];
    // find a label spot inside the zone: try a grid of points across its box, nearest the middle first
    let spot = null;
    const cx = (bb[0]+bb[2])/2, cy = (bb[1]+bb[3])/2, cand = [];
    for(let i = 1; i < 10; i++) for(let j = 1; j < 10; j++) cand.push([bb[0]+(bb[2]-bb[0])*i/10, bb[1]+(bb[3]-bb[1])*j/10]);
    cand.sort((a, b) => Math.hypot(a[0]-cx, a[1]-cy) - Math.hypot(b[0]-cx, b[1]-cy));
    for(const c of cand) if(inGeom(c[0], c[1], f.geometry)){ spot = c; break; }
    if(!spot) continue;
    const lab = L.marker([spot[1], spot[0]], {keyboard:false, zIndexOffset:500,
      icon: L.divIcon({className:"", html:'<span class="deerlab">Zone ' + Number(z) + '</span>', iconSize:[0,0]})}).addTo(deerLayer);
    lab.on("click", ev => { L.DomEvent.stop(ev); if(window.NSHunt && NSHunt.onMapClick && NSHunt.onMapClick(ev)) return; highlightZone(Number(z)); });
  }
  applyLayer("deer");
  if(last) check(last[0], last[1], "You're");
}).catch(() => {});
function deerZoneAt(lat, lng){
  for(const a of deerAreas){
    const b = a.bb;
    if(lng<b[0]||lng>b[2]||lat<b[1]||lat>b[3]) continue;
    if(inGeom(lng, lat, a.f.geometry)) return a.f.properties.z;
  }
  return null;
}

// Protected areas and reserves from the Province of Nova Scotia (stored on the phone)
const PROT = {
  wild: {color:"#15803d", fill:0.22},
  park: {color:"#0d9488", fill:0.22},
  wma: {color:"#ea580c", fill:0.15, dash:"6 5"},
  fn: {color:"#a16207", fill:0.25},
  trust: {color:"#64748b", fill:0.18, dash:"6 5"}
};
const protLayers = {}, protAreas = [];
for(const k in PROT) protLayers[k] = L.layerGroup();
fetch("protected.geojson").then(r => r.json()).then(data => {
  for(const f of data.features){
    const st = PROT[f.properties.g]; if(!st) continue;
    const lyr = L.geoJSON(f, {interactive:false, style:{color:st.color, weight:2, fillColor:st.color, fillOpacity:st.fill, dashArray:st.dash || null}});
    lyr.addTo(protLayers[f.properties.g]);
    const bb = bboxOf(f.geometry);
    if(f.properties.t === "Game sanctuary"){
      const has = (x, y) => x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3];
      if(has(-62.5, 45.15)) f.properties.sp = "liscomb"; else if(has(-64.43, 45.56)) f.properties.sp = "chignecto";
    }
    protAreas.push({f, bb});
  }
  for(const k in PROT) applyLayer(k);
  if(last) check(last[0], last[1], "You're");
}).catch(() => {});
function names(list){ return [...new Set(list.map(x => x.n ? x.n + " (" + x.t.toLowerCase() + ")" : x.t))].join(", "); }
function protectedAt(lat, lng){
  const hits = [];
  for(const a of protAreas){
    const b = a.bb;
    if(lng<b[0]||lng>b[2]||lat<b[1]||lat>b[3]) continue;
    if(inGeom(lng, lat, a.f.geometry)) hits.push(a.f.properties);
  }
  return hits;
}

// Crown land, stored on the phone so it works with no signal
let parcels = [];
const crownStyle = {color:"#d6127e", weight:2, fillColor:"#d6127e", fillOpacity:0.35};
const hiStyle = {color:"#ffea00", weight:4, fillOpacity:0.5};
let crownLayer, hi;

function bboxOf(g){
  let a=180,b=90,c=-180,d=-90;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  for(const p of polys) for(const ring of p) for(const [x,y] of ring){ if(x<a)a=x; if(y<b)b=y; if(x>c)c=x; if(y>d)d=y; }
  return [a,b,c,d];
}
function inRing(x,y,r){
  let ins=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++){
    const [xi,yi]=r[i],[xj,yj]=r[j];
    if(((yi>y)!==(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi)) ins=!ins;
  }
  return ins;
}
function inGeom(x,y,g){
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  for(const p of polys){
    if(!inRing(x,y,p[0])) continue;
    let hole=false;
    for(let k=1;k<p.length;k++) if(inRing(x,y,p[k])){ hole=true; break; }
    if(!hole) return true;
  }
  return false;
}
function findParcel(lat,lng){
  for(const q of parcels){
    const b=q.bb;
    if(lng<b[0]||lng>b[2]||lat<b[1]||lat>b[3]) continue;
    if(inGeom(lng,lat,q.f.geometry)) return q;
  }
  return null;
}
function nearestEdgeKm(lat,lng){
  // rough distance to nearest crown parcel box, for "how far" hints
  let best=Infinity;
  const kx=111.32*Math.cos(lat*Math.PI/180), ky=110.57;
  for(const q of parcels){
    const b=q.bb;
    const dx=Math.max(b[0]-lng,0,lng-b[2])*kx, dy=Math.max(b[1]-lat,0,lat-b[3])*ky;
    const d=Math.hypot(dx,dy); if(d<best) best=d;
  }
  return best;
}

var statusPoint = null;
function check(lat,lng,who){
  statusPoint = [lat, lng]; statusWho = who;
  // outside Nova Scotia: that province's own maps, if it has any (a spot on an NS parcel or protected area stays with NS)
  const pc = provinceAt(lat, lng) || provinceByData(lat, lng);
  if(pc && pc !== "ns" && !findParcel(lat, lng) && !protectedAt(lat, lng).length){
    if(hi){ crownLayer.resetStyle(hi); hi = null; }
    regionCheck(pc, lat, lng, who); return;
  }
  if(provHi){ provHi.setStyle(crownStyle); provHi = null; }
  if(!parcels.length) return;
  const q = findParcel(lat,lng);
  if(hi){ q && hi===q.layer ? 0 : crownLayer.resetStyle(hi); hi=null; }
  if(q){
    hi=q.layer; hi.setStyle(hiStyle);
    const p=q.f.properties;
    const pa = protectedAt(lat,lng);
    setStatus(true, who + " ON crown land", "PID " + p.p + " · " + p.a + " acres (" + p.h + " ha)" + (pa.length ? " · Inside " + names(pa) : ""));
  } else {
    const km = nearestEdgeKm(lat,lng);
    const hint = km < 0.05 ? "Right at the edge of a crown parcel." : "Nearest crown land about " + (km < 1 ? Math.round(km*1000) + " m" : km.toFixed(1) + " km") + " away.";
    const pa = protectedAt(lat,lng);
    const pub = pa.filter(x => x.g === "wild" || x.g === "park" || x.g === "wma");
    const fn = pa.find(x => x.g === "fn"), trust = pa.find(x => x.g === "trust");
    if(pub.length) setStatus("prot", who + " in a protected area", "Inside " + names(pub) + ". Public land with its own rules (motor vehicles, hunting, camping), separate from regular crown land.");
    else if(fn) setStatus(false, who + " on a First Nations reserve", "Inside " + names([fn]) + ". Not crown land.");
    else if(trust) setStatus(false, who + " NOT on crown land", "Inside " + names([trust]) + ", privately protected land. " + hint);
    else setStatus(false, who + " NOT on crown land", hint);
  }
}

fetch("crown.geojson").then(r => r.json()).then(data => {
  crownLayer = L.geoJSON(data, {
    style: crownStyle,
    onEachFeature(f, layer){
      parcels.push({f, layer, bb: bboxOf(f.geometry)});
    },
    interactive:false
  });
  if(layerOn.crown) crownLayer.addTo(map);
  document.getElementById("loading").remove();
  if(last) check(last[0], last[1], "You're");
}).catch(() => {
  document.getElementById("loading").textContent = "Couldn't load crown land. Open once with signal to save it.";
});

// ---------- Other provinces and territories ----------
// Each province's layers come as a pack (prov/<code>/*.geojson), loaded only when you're there or ask for it,
// and kept on the phone after that. Nova Scotia's layers above are unchanged and always load.
const PROV_NAMES = {nl:"Newfoundland and Labrador", pe:"Prince Edward Island", ns:"Nova Scotia", nb:"New Brunswick", qc:"Quebec", on:"Ontario",
  mb:"Manitoba", sk:"Saskatchewan", ab:"Alberta", bc:"British Columbia", yt:"Yukon", nt:"Northwest Territories", nu:"Nunavut"};
const OGL_CA = '<a href="https://open.canada.ca/en/open-government-licence-canada" target="_blank" rel="noopener noreferrer">Open Government Licence – Canada</a>';
// who supplied each layer and under which licence: shown in Data sources once that province is loaded, and on its first load
const PROV_SOURCES = {
  nb: 'Crown land, wildlife management zones, wildlife refuges and wildlife management areas: Province of New Brunswick. Contains information licensed under the <a href="https://www.snb.ca/e/2000/data-E.html" target="_blank" rel="noopener noreferrer">Open Government Licence – New Brunswick</a>.',
  cpcad: 'Protected and conserved areas: Canadian Protected and Conserved Areas Database, Environment and Climate Change Canada. Contains information licensed under the ' + OGL_CA + '. Its boundaries are for planning, not legal boundaries.',
  clss: 'First Nations reserves and other Indigenous lands: Natural Resources Canada, Canada Lands Survey System. Contains information licensed under the ' + OGL_CA + '.',
  on: 'Crown land (unpatented land), wildlife management units and crown game preserves: Ontario Ministry of Natural Resources. Contains information licensed under the <a href="https://www.ontario.ca/page/open-government-licence-ontario" target="_blank" rel="noopener noreferrer">Open Government Licence – Ontario</a>. The crown land layer is for planning and mapping only.',
  mb: 'Game hunting areas: contains information from the Government of Manitoba, licensed under the <a href="https://www.gov.mb.ca/asset_library/en/legal/OpenMB-Information-Data-Use-Licence.pdf" target="_blank" rel="noopener noreferrer">OpenMB Information and Data Use License</a> (Manitoba.ca/OpenMB).',
  sk: 'Wildlife management zones: Government of Saskatchewan. Contains information licensed under the <a href="https://gisappl.saskatchewan.ca/Html5Ext/Resources/GOS_Standard_Unrestricted_Use_Data_Licence_v2.0.pdf" target="_blank" rel="noopener noreferrer">Government of Saskatchewan Standard Unrestricted Use Data Licence (Version 2.0)</a>.',
  ab: 'Wildlife management units: Government of Alberta. Contains information licensed under the <a href="https://open.alberta.ca/licence" target="_blank" rel="noopener noreferrer">Open Government Licence – Alberta</a>.',
  bc: 'Wildlife management units: Province of British Columbia. Contains information licensed under the <a href="https://www2.gov.bc.ca/gov/content/data/policy-standards/open-data/open-government-licence-bc" target="_blank" rel="noopener noreferrer">Open Government Licence – British Columbia</a>.',
  yt: 'Game management areas: Government of Yukon, generalized from the legal boundaries and not for legal use. Contains information licensed under the <a href="https://open.yukon.ca/data/open-government-licence-yukon" target="_blank" rel="noopener noreferrer">Open Government Licence – Yukon</a>.'
};
const PROV_HAS = {crown:"crown land", zones:"wildlife management zones", refuges:"wildlife refuges and wildlife management areas", protected:"parks and other protected and conserved areas", reserves:"First Nations reserves"};
// what each province calls its hunting zones and its no-hunting areas
const PROV_HAS_BY = {on:{zones:"wildlife management units", refuges:"crown game preserves"}, mb:{zones:"game hunting areas"},
  ab:{zones:"wildlife management units"}, bc:{zones:"wildlife management units"},
  yt:{zones:"game management areas", reserves:"Yukon First Nations settlement lands"},
  nt:{reserves:"First Nations reserves and land claim lands"}, nu:{reserves:"Inuit owned lands surveyed by Canada"}};
const ZONE_WORD = {nb:"WMZ", on:"WMU", mb:"GHA", sk:"WMZ", ab:"WMU", bc:"MU", yt:"GMA"};
// protected area kinds from the national database, shown with the matching Nova Scotia layer switch
const KIND_TOGGLE = {np:"park", pp:"park", gov:"wild", nwa:"wma", mbs:"wma", wr:"wma", wma:"wma", cgp:"wma", priv:"trust", fed:"trust"};
for(const k of ["crown", "deer", "park", "wild", "wma", "trust", "fn"]){ provGroups[k] = L.layerGroup(); provApply(k); }
const provData = {}, provBusy = {}, provFailed = {};
var provIndex = null, canadaAreas = [], statusWho = "You're";
let provOn = [];
try{ provOn = JSON.parse(localStorage.getItem("provOn") || "[]").filter(c => PROV_NAMES[c] && c !== "ns"); }catch(e){}
const saveProvOn = () => { try{ localStorage.setItem("provOn", JSON.stringify(provOn)); }catch(e){} };
const provShade = L.layerGroup().addTo(map);
const mbText = b => b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : Math.max(1, Math.round(b / 1e6)) + " MB";
const titleCase = t => String(t || "").toLowerCase().replace(/(^|[\s(\-'])([a-z\u00e0-\u00ff])/g, (m, a, b) => a + b.toUpperCase()).replace(/\bNo\. /g, "No. ");
const packSize = c => { const P = provIndex && provIndex.provinces[c]; return P ? Object.values(P.files).reduce((t, v) => t + v, 0) : 0; };
const inBox = (b, lat, lng) => !(lng < b[0] || lng > b[2] || lat < b[1] || lat > b[3]);

// which province or territory a spot is in: the fine outline of a loaded pack first, then the coarse outline of Canada
function provinceAt(lat, lng){
  for(const c in provData){ const o = provData[c].outline; if(o && inBox(o.bb, lat, lng) && inGeom(lng, lat, o.f.geometry)) return c; }
  for(const a of canadaAreas) if(inBox(a.bb, lat, lng) && inGeom(lng, lat, a.f.geometry)) return a.c;
  return null;
}

// a pack file: from the phone if it's there, otherwise downloaded and kept (older copies are dropped once a newer one is kept)
async function provFile(c, name, built){
  const url = "prov/" + c + "/" + name + ".geojson", key = new URL(url + "?v=" + built, location.href).href;
  const cache = await caches.open("crown-prov");
  let r = await cache.match(key);
  if(!r){
    try{
      const net = await fetch(url, {cache:"no-cache"});
      if(!net.ok) throw new Error("HTTP " + net.status);
      await cache.put(key, net.clone());
      for(const q of await cache.keys()) if(q.url !== key && q.url.split("?")[0] === key.split("?")[0]) cache.delete(q);
      r = net;
    }catch(err){
      // no signal: an older copy is better than nothing
      for(const q of await cache.keys()) if(q.url.split("?")[0] === key.split("?")[0]){ r = await cache.match(q); break; }
      if(!r) throw err;
    }
  }
  return r.json();
}
async function provPackSaved(c){
  const P = provIndex && provIndex.provinces[c]; if(!P) return false;
  try{
    const keys = (await (await caches.open("crown-prov")).keys()).map(q => q.url.split("?")[0]);
    return Object.keys(P.files).every(n => keys.includes(new URL("prov/" + c + "/" + n + ".geojson", location.href).href));
  }catch(e){ return false; }
}
async function provPackDelete(c){
  const cache = await caches.open("crown-prov");
  for(const q of await cache.keys()) if(q.url.includes("/prov/" + c + "/")) await cache.delete(q);
}

function zoneLabels(R, feats, word){
  const best = {};
  for(const f of feats){ const bb = bboxOf(f.geometry), area = (bb[2]-bb[0]) * (bb[3]-bb[1]); const z = f.properties.z;
    if(!best[z] || area > best[z].area) best[z] = {f, bb, area}; }
  for(const z in best){
    const {f, bb} = best[z], cx = (bb[0]+bb[2])/2, cy = (bb[1]+bb[3])/2, cand = [];
    for(let i = 1; i < 10; i++) for(let j = 1; j < 10; j++) cand.push([bb[0]+(bb[2]-bb[0])*i/10, bb[1]+(bb[3]-bb[1])*j/10]);
    cand.sort((a, b) => Math.hypot(a[0]-cx, a[1]-cy) - Math.hypot(b[0]-cx, b[1]-cy));
    const spot = cand.find(p => inGeom(p[0], p[1], f.geometry)); if(!spot) continue;
    L.marker([spot[1], spot[0]], {keyboard:false, interactive:false, zIndexOffset:500,
      icon: L.divIcon({className:"", html:'<span class="deerlab">' + esc(word) + ' ' + esc(z) + '</span>', iconSize:[0,0]})}).addTo(R.groups.deer);
  }
}
function addPack(c, R, name, data){
  const feats = (data.features || []).filter(f => f.geometry && /Polygon/.test(f.geometry.type));
  if(name === "outline"){ if(feats[0]) R.outline = {f:feats[0], bb:bboxOf(feats[0].geometry)}; return; }
  if(name === "crown"){
    L.geoJSON({type:"FeatureCollection", features:feats}, {style:crownStyle, interactive:false,
      onEachFeature(f, layer){ R.crown.push({f, layer, bb:bboxOf(f.geometry)}); }}).addTo(R.groups.crown);
  } else if(name === "zones"){
    const fc = {type:"FeatureCollection", features:feats};
    L.geoJSON(fc, {interactive:false, style:{color:"#ffffff", weight:6, opacity:0.8, fill:false}}).addTo(R.groups.deer);
    L.geoJSON(fc, {interactive:false, style:{color:"#b91c1c", weight:3, dashArray:"10 5", fill:false}}).addTo(R.groups.deer);
    for(const f of feats) R.zones.push({f, bb:bboxOf(f.geometry)});
    zoneLabels(R, feats, ZONE_WORD[c] || "Zone");
  } else if(name === "reserves"){
    const st = PROT.fn;
    for(const f of feats){ f.properties.n = titleCase(f.properties.n); f.properties.t = f.properties.t || "First Nations reserve"; R.res.push({f, bb:bboxOf(f.geometry)}); }
    L.geoJSON({type:"FeatureCollection", features:feats}, {interactive:false, style:{color:st.color, weight:2, fillColor:st.color, fillOpacity:st.fill}}).addTo(R.groups.fn);
  } else {   // protected, refuges
    const by = {};
    for(const f of feats){ if(f.properties.n) f.properties.n = String(f.properties.n).replace(/ Of (Canada|the) /g, (m, w) => " of " + w + " ").replace(/ Of Canada$/, " of Canada"); const g = KIND_TOGGLE[f.properties.k] || "trust"; (by[g] = by[g] || []).push(f); R.prot.push({f, bb:bboxOf(f.geometry)}); }
    for(const g in by){ const st = PROT[g];
      L.geoJSON({type:"FeatureCollection", features:by[g]}, {interactive:false, style:{color:st.color, weight:2, fillColor:st.color, fillOpacity:st.fill, dashArray:st.dash || null}}).addTo(R.groups[g]); }
  }
}

function loadProvince(c){
  if(provData[c]) return Promise.resolve(true);
  if(provBusy[c]) return provBusy[c];
  const P = provIndex && provIndex.provinces[c];
  if(!P) return Promise.resolve(false);
  delete provFailed[c];
  provBusy[c] = (async () => {
    const R = {crown:[], prot:[], res:[], zones:[], outline:null, groups:{}};
    for(const g in provGroups) R.groups[g] = L.layerGroup();
    for(const name of Object.keys(P.files)) addPack(c, R, name, await provFile(c, name, P.built + "-" + P.files[name]));
    provData[c] = R;
    for(const g in R.groups) R.groups[g].addTo(provGroups[g]);
    if(!provOn.includes(c)){ provOn.push(c); saveProvOn(); }
    drawShade(); provCredits();
    if(statusPoint) check(statusPoint[0], statusPoint[1], statusWho);
    areaAt = null;
    provNotice(c);
    return true;
  })().catch(err => { provFailed[c] = true; if(statusPoint) check(statusPoint[0], statusPoint[1], statusWho); return false; })
    .finally(() => { delete provBusy[c]; refreshLoadBtn(); });
  refreshLoadBtn();
  if(statusPoint) check(statusPoint[0], statusPoint[1], statusWho);
  return provBusy[c];
}
function unloadProvince(c){
  const R = provData[c]; if(!R) return;
  for(const g in R.groups) provGroups[g].removeLayer(R.groups[g]);
  if(provHi && R.crown.some(q => q.layer === provHi)){ provHi = null; }
  delete provData[c];
  provOn = provOn.filter(x => x !== c); saveProvOn();
  drawShade(); provCredits(); refreshLoadBtn();
  if(statusPoint) check(statusPoint[0], statusPoint[1], statusWho);
}

// provinces you haven't loaded yet are shaded grey, with a button to load the one you're looking at
function drawShade(){
  provShade.clearLayers();
  if(!provIndex) return;
  for(const a of canadaAreas) if(a.c !== "ns" && provIndex.provinces[a.c] && !provData[a.c])
    L.geoJSON(a.f, {interactive:false, style:{color:"#475569", weight:1.5, dashArray:"4 6", fillColor:"#64748b", fillOpacity:0.1}}).addTo(provShade);
}
const provBtn = document.getElementById("provLoad");
function refreshLoadBtn(){
  if(!provBtn) return;
  const ctr = map.getCenter();
  let c = map.getZoom() >= 5 ? provinceAt(ctr.lat, ctr.lng) : null;
  if(!c || c === "ns" || provData[c] || !(provIndex && provIndex.provinces[c])){
    // the spot you checked may be in a province that isn't loaded, even if the map has moved on
    const s = statusPoint && provinceAt(statusPoint[0], statusPoint[1]);
    c = s && s !== "ns" && !provData[s] && provIndex && provIndex.provinces[s] ? s : null;
  }
  if(!c){ provBtn.hidden = true; return; }
  provBtn.hidden = false;
  provBtn.dataset.c = c;
  provBtn.disabled = !!provBusy[c];
  provBtn.textContent = provBusy[c] ? "Loading " + PROV_NAMES[c] + "…" : (provFailed[c] ? "Couldn't load. Try " : "Load ") + PROV_NAMES[c] + " (" + mbText(packSize(c)) + ")";
}
if(provBtn) provBtn.onclick = () => { const c = provBtn.dataset.c; if(c) loadProvince(c); };
map.on("moveend", refreshLoadBtn);

// what's at a spot in a loaded province, and the status line for it (Nova Scotia keeps its own, in check() above)
function regionAt(c, lat, lng){
  const R = provData[c], hits = list => list.filter(a => inBox(a.bb, lat, lng) && inGeom(lng, lat, a.f.geometry));
  return {crown:hits(R.crown)[0] || null, prot:hits(R.prot).map(a => a.f.properties), res:hits(R.res).map(a => a.f.properties)[0] || null,
    zone:(hits(R.zones)[0] || {f:{properties:{}}}).f.properties.z || null};
}
var provHi = null;
// distance to the nearest crown parcel's edge (big parcels' boxes overlap everything, so boxes alone aren't enough here)
function nearestKm(list, lat, lng){
  const kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57;
  const boxKm = b => Math.hypot(Math.max(b[0]-lng, 0, lng-b[2]) * kx, Math.max(b[1]-lat, 0, lat-b[3]) * ky);
  let best = Infinity;
  for(const q of list.map(q => [boxKm(q.bb), q]).sort((a, b) => a[0] - b[0])){
    if(q[0] >= best) break;
    const g = q[1].f.geometry, polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    for(const p of polys) for(const r of p) for(let i = 1; i < r.length; i++){
      const ax = (r[i-1][0]-lng) * kx, ay = (r[i-1][1]-lat) * ky, bx = (r[i][0]-lng) * kx, by = (r[i][1]-lat) * ky;
      const dx = bx - ax, dy = by - ay, L2 = dx*dx + dy*dy, t = L2 ? Math.max(0, Math.min(1, -(ax*dx + ay*dy) / L2)) : 0;
      const d = Math.hypot(ax + t*dx, ay + t*dy); if(d < best) best = d;
    }
  }
  return best;
}
// a spot just off a province's outline (a beach, a spit) can still be inside one of its loaded areas
function provinceByData(lat, lng){
  for(const c in provData){
    const R = provData[c];
    if(R.outline && !inBox(R.outline.bb, lat, lng)) continue;
    const h = regionAt(c, lat, lng);
    if(h.crown || h.prot.length || h.res) return c;
  }
  return null;
}
function regionCheck(c, lat, lng, who){
  const name = PROV_NAMES[c] || "this province", R = provData[c];
  if(provHi){ provHi.setStyle(crownStyle); provHi = null; }
  refreshLoadBtn();
  // the province you're standing in loads by itself; others wait for a tap
  if(!R && who === "You're" && provIndex && provIndex.provinces[c] && !provFailed[c] && !provBusy[c]) loadProvince(c);
  if(!R){
    if(!(provIndex && provIndex.provinces[c])) setStatus(false, who + " in " + name, "The app doesn't have crown land or protected area maps for " + name + " yet.");
    else if(provBusy[c]) setStatus(false, who + " in " + name, "Loading " + name + "'s crown land and protected areas (" + mbText(packSize(c)) + ")…");
    else if(provFailed[c]) setStatus(false, who + " in " + name, "Couldn't load " + name + "'s maps. Check your signal and tap the button below to try again.");
    else setStatus(false, who + " in " + name, "Tap “Load " + name + "” below to see what the app has for it (" + mbText(packSize(c)) + ").");
    return;
  }
  const h = regionAt(c, lat, lng);
  const zone = h.zone && Modes.hunt() ? " · " + (ZONE_WORD[c] || "Zone") + " " + h.zone : "";
  const pub = h.prot.filter(x => x.k !== "priv" && x.k !== "fed");
  if(h.crown){
    provHi = h.crown.layer; provHi.setStyle(hiStyle);
    setStatus(true, who + " ON crown land", name + " crown land" + (h.prot.length ? " · Inside " + names(h.prot) : "") + zone);
  } else if(pub.length) setStatus("prot", who + " in a protected area", "Inside " + names(pub) + ". Public land with its own rules (motor vehicles, hunting, camping)." + zone);
  else if(h.res && /reserve/i.test(h.res.t)) setStatus(false, who + " on a First Nations reserve", "Inside " + names([h.res]) + ". Not crown land." + zone);
  else if(h.res) setStatus(false, who + " on Indigenous-owned land", "Inside " + names([h.res]) + ". Not crown land." + zone);
  else if(R.crown.length){
    const km = nearestKm(R.crown, lat, lng);
    const hint = km < 0.05 ? "Right at the edge of a crown parcel." : km === Infinity ? "" : "Nearest crown land about " + (km < 1 ? Math.round(km*1000) + " m" : km.toFixed(1) + " km") + " away.";
    setStatus(false, who + " NOT on crown land", (h.prot.length ? "Inside " + names(h.prot) + ", privately protected land. " : "") + hint + zone);
  }
  else setStatus(false, who + " in " + name, "The app has no free crown land map for " + name + " yet" + (h.prot.length ? ". Inside " + names(h.prot) : "") + "." + zone);
}
// protected-area warnings for loaded provinces (added to Nova Scotia's in areaRules)
function regionRules(lat, lng){
  const out = [], c = provinceAt(lat, lng) || provinceByData(lat, lng);
  if(!c || !provData[c]) return out;
  for(const a of regionAt(c, lat, lng).prot){
    const n = a.n || a.t, k = "area:" + c + ":" + a.k + ":" + n;
    if(a.k === "np") out.push([k, "Inside " + n, "No hunting in national parks. Federal firearm rules apply."]);
    else if(a.k === "nwa") out.push([k, "Inside " + n, "Hunting and trapping gear isn't allowed in national wildlife areas."]);
    else if(a.k === "mbs") out.push([k, "Inside " + n, "No migratory bird hunting here."]);
    else if(a.k === "pp") out.push([k, "Inside " + n, "Hunting is prohibited or restricted in provincial parks."]);
    else if(a.k === "wr" && c === "nb") out.push([k, "Inside " + n, "Hunting isn't allowed in New Brunswick wildlife refuges."]);
    else if(a.k === "cgp") out.push([k, "Inside " + n, "Hunting and trapping aren't allowed in Ontario crown game preserves."]);
  }
  return out;
}

// first time a province loads: what's in it, who it's from, and that it's for reference only
function provNotice(c){
  let seen = false; try{ seen = localStorage.getItem("provSeen_" + c) === "1"; }catch(e){}
  if(seen || document.getElementById("provBox") || firstRun) return;
  const P = provIndex.provinces[c], name = PROV_NAMES[c];
  const has = Object.keys(P.files).filter(k => PROV_HAS[k] && (Modes.hunt() || (k !== "zones" && k !== "refuges"))).map(k => (PROV_HAS_BY[c] || {})[k] || PROV_HAS[k]);
  const list = has.length > 2 ? has.slice(0, -1).join(", ") + ", and " + has[has.length - 1] : has.join(" and ");
  const box = document.createElement("div");
  box.id = "provBox"; box.className = "nsprd";
  box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "provTitle");
  box.innerHTML = '<div class="nsprdcard"><b id="provTitle">' + esc(name) + ' maps loaded</b>' +
    '<p>For ' + esc(name) + ' the app shows ' + esc(list) + '.' + (P.files.crown ? '' : ' It has no free crown land map for ' + esc(name) + ' yet.') + '</p>' +
    '<p>These maps are for reference only. They aren\u2019t legal boundaries and may be out of date. Check ' + esc(name) + (Modes.hunt() ? '\u2019s hunting rules before you hunt.' : '\u2019s rules before you go.') + '</p>' +
    '<p class="nsprdsmall">' + (P.credits || []).filter(k => PROV_SOURCES[k]).map(k => PROV_SOURCES[k]).join(" ") + '</p>' +
    '<div class="nsprdbtns"><button class="go">OK</button></div></div>';
  box.querySelector(".go").onclick = () => { try{ localStorage.setItem("provSeen_" + c, "1"); }catch(e){} box.remove(); };
  document.body.appendChild(box);
  box.querySelector(".go").focus();
}
// Data sources lists only the provinces you've loaded
function provCredits(){
  const el = document.getElementById("provCredits"); if(!el) return;
  const loaded = Object.keys(provData).sort();
  el.hidden = !loaded.length;
  el.innerHTML = loaded.map(c => '<b>' + esc(PROV_NAMES[c]) + ':</b> ' + (provIndex.provinces[c].credits || []).filter(k => PROV_SOURCES[k]).map(k => PROV_SOURCES[k]).join(" ")).join("<br>");
}

// start-up: the list of packs and Canada's outline (both kept on the phone by the app's offline cache),
// then the provinces you've loaded before, then the street maps list
const packsListed = Promise.all([
  fetch("prov/index.json", {cache:"no-cache"}).then(r => r.json()).then(j => { if(j && j.provinces) provIndex = j; }).catch(() => {}),
  fetch("prov/canada.geojson").then(r => r.json()).then(d => {
    canadaAreas = (d.features || []).filter(f => f.geometry && PROV_NAMES[f.properties.c]).map(f => ({c:f.properties.c, f, bb:bboxOf(f.geometry)}));
  }).catch(() => {})
]).then(() => {
  drawShade(); showSaved();
  for(const c of provOn) loadProvince(c);
  refreshLoadBtn();
  if(statusPoint) check(statusPoint[0], statusPoint[1], statusWho);
});
const listMaps = () => Promise.all(MAPS_HOSTS.map((h, i) => fetch(h + "maps.json", {cache:"no-cache", credentials:"omit"}).then(r => r.json()).then(j => {
  try{ localStorage.setItem(i ? "mapsIndex" + (i + 1) : "mapsIndex", JSON.stringify(j)); }catch(e){}
  if(addMaps(j, h)){ for(const k in ARCHIVES) mapSaved(k).then(b => { if(b) bmSaved.add(k); }); rebuildStreet(); showSaved(); }
  return true;
}).catch(() => false)));
let mapsListed = listMaps();
// backup.js: download an area again after a restore, once what there is to download is known (a new phone has to
// fetch both lists first, or a province would be saved without its street map). False: try again another time.
async function offRestore(k){
  await packsListed;
  let listed = (await mapsListed).every(Boolean);
  if(!ARCHIVES[k] && !listed){ mapsListed = listMaps(); listed = (await mapsListed).every(Boolean); }
  if(!ARCHIVES[k] && !listed) return false;
  if(k !== "ns" && !(provIndex && provIndex.provinces[k])) return false;
  offStart(k);
  return true;
}

// Live GPS (works without cell signal)
let me, acc, following = true, last = null;
const followBtn = document.getElementById("follow");
function setFollow(v){ following = v; followBtn.classList.toggle("active", v); followBtn.classList.remove("finding"); followBtn.setAttribute("aria-label", v ? "Following you" : "Find me"); }
let gpsDenied = false;   // location blocked on this phone; the party is told so it can still list you
function gpsError(err){
  if(err && err.code === 1) gpsDenied = true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const why = err && err.code === 1
    ? (ios ? "Location is blocked. On your iPhone open Settings › Privacy & Security › Location Services, make sure it's on, tap Safari Websites and choose While Using the App, with Precise Location on. Then close this app fully, reopen it and tap Find me."
           : "Location is blocked. Long-press the app icon › App info › Permissions › Location › Allow (in Chrome: the icon left of the address › Permissions › Location). Then reopen and tap Find me.")
    : err && err.code === 3 ? "Still waiting for a GPS fix. Try again in the open, away from buildings."
    : "Couldn't get your location" + (err && err.message ? " (" + err.message + ")" : "") + ".";
  setStatus(false, "Can't find you right now", why + " [phone said: " + (err && err.message ? err.message : "code " + (err && err.code)) + "]");
  try{ navigator.permissions && navigator.permissions.query({name:"geolocation"}).then(r => {
    const sm = document.querySelector("#status small"); if(sm) sm.textContent += " [permission: " + r.state + "]";
  }).catch(() => {}); }catch(e){}
}
function centerOn(ll){ map.setView(ll, Math.max(map.getZoom(), 15), {animate:true}); }
followBtn.onclick = () => {
  setFollow(true);
  if(last){ centerOn(last); check(last[0], last[1], "You're"); }
  if(!("geolocation" in navigator)) return;
  followBtn.classList.add("finding");
  // ask for a fresh fix right now instead of waiting for the next update
  navigator.geolocation.getCurrentPosition(p => { onPos(p); centerOn(last); setFollow(true); },
    err => { setFollow(!!last); if(!last) gpsError(err); },
    {enableHighAccuracy:true, maximumAge:0, timeout:20000});
  startWatch();
};
map.on("dragstart", () => setFollow(false));

function onPos(p){
  const ll = [p.coords.latitude, p.coords.longitude];
  const first = !last; last = ll; gpsDenied = false;
  try{ localStorage.setItem("lastSpot", JSON.stringify(ll)); }catch(e){}
  lastFix = {acc:p.coords.accuracy, alt:p.coords.altitude, altAcc:p.coords.altitudeAccuracy, spd:p.coords.speed, t:Date.now()};
  // each step on its own, so one that fails (say, somewhere the app has no maps for) can't stop the next,
  // above all sending your spot to the party
  try{ if(typeof huntOnFix === "function") huntOnFix(ll, lastFix); }catch(e){}   // track recording (hunt.js)
  if(!me){
    acc = L.circle(ll, {radius:p.coords.accuracy, color:"#1a73e8", weight:1, fillOpacity:.12, interactive:false}).addTo(map);
    me = L.circleMarker(ll, {radius:10, color:"#fff", weight:3, fillColor:"#1a73e8", fillOpacity:1}).addTo(map);
    me.bindPopup(() => typeof party !== "undefined" ? party.myInfo() : "You");
    me.on("click", ev => L.DomEvent.stop(ev));
  } else { me.setLatLng(ll); acc.setLatLng(ll).setRadius(p.coords.accuracy); }
  if(p.coords.heading != null && !isNaN(p.coords.heading) && p.coords.speed > 1) gpsCourse = p.coords.heading;
  try{ updateNav(); }catch(e){}
  try{ if(typeof shareTick === "function") shareTick(); }catch(e){}
  try{ if(typeof areaAlerts === "function") areaAlerts(ll); }catch(e){}
  // The first fix jumps straight there. An animated zoom at launch stretches everything drawn on the map while it
  // runs, so the blue dot swelled to most of the screen's width every time the app opened.
  if(following){ map.setView(ll, first ? 15 : map.getZoom(), first ? {animate:false} : {}); check(ll[0], ll[1], "You're"); }
}
let watchId = null, lastFix = null;
function startWatch(){
  if(!("geolocation" in navigator)) return;
  if(watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = navigator.geolocation.watchPosition(onPos, err => { if(!last || err.code === 1) gpsError(err); },
    {enableHighAccuracy:true, maximumAge:3000, timeout:30000});
}
if("geolocation" in navigator){
  startWatch();
  // phones pause GPS when the app is in the background; restart it when you come back
  document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") startWatch(); });
} else {
  setStatus(false, "No GPS in this browser", "Tap the map to check any spot.");
}

let pin;
map.on("click", e => {
  if(window.NSHunt && NSHunt.onMapClick && NSHunt.onMapClick(e)) return;   // measuring (hunt.js)
  if(typeof clearDeerHi === "function") clearDeerHi();
  const sh = document.getElementById("sheet");
  if(!sh.hidden){ sh.hidden = true; sh.dataset.mode = ""; return; }
  if(panel){ setPanel(""); return; }
  setFollow(false);
  if(pin) pin.setLatLng(e.latlng); else pin = L.marker(e.latlng).addTo(map);
  check(e.latlng.lat, e.latlng.lng, "That spot is");
});


// ---------- Markers and waypoint navigation (saved on this phone) ----------
const ICONS = ["🦌","🛖","🪜","📷","🐾","🎯","🌽","🍎","💧","🚗","⛺","🔥","🥾","🌲","🎣","🏠","⚠️","📍","⭐"];
const HUNT_ICONS = ["🦌","🛖","🪜","📷","🐾","🎯","🌽","🍎"];
const ICON_NAMES = {"🦌":"Deer seen","🛖":"Ground blind","🪜":"Tree stand","📷":"Trail camera","🐾":"Tracks / rub / scrape","🎯":"Shot / deer down","🌽":"Bait pile","🍎":"Food source","💧":"Water","🚗":"Truck","⛺":"Camp","🔥":"Fire","🥾":"Trailhead","🌲":"Landmark tree","🎣":"Fishing spot","🏠":"House / no hunting","⚠️":"Hazard","📍":"Spot","⭐":"Favourite"};
const partyOn = () => typeof party !== "undefined" && party.inParty();
const allMarkers = () => markers.concat(typeof party !== "undefined" ? party.sharedMarkers() : []);
const findMarker = id => allMarkers().find(m => m.id === id);
let markers = [];
try{ markers = JSON.parse(localStorage.getItem("markers") || "[]"); }catch(e){}
let targetId = null;
try{ targetId = localStorage.getItem("target"); }catch(e){}
let gpsCourse = null, compass = null;
const mkLayer = L.layerGroup().addTo(map);
const navLine = L.polyline([], {color:"#d6127e", weight:3, dashArray:"8 8", interactive:false}).addTo(map);
const sheet = document.getElementById("sheet");
const esc = t => String(t).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function saveMarkers(){
  try{ localStorage.setItem("markers", JSON.stringify(markers)); localStorage.setItem("target", targetId || ""); }catch(e){}
}
function distM(a, b){
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b[0]-a[0])*toR, dLng = (b[1]-a[1])*toR;
  const h = Math.sin(dLat/2)**2 + Math.cos(a[0]*toR)*Math.cos(b[0]*toR)*Math.sin(dLng/2)**2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function bearing(a, b){
  const toR = Math.PI / 180;
  const y = Math.sin((b[1]-a[1])*toR) * Math.cos(b[0]*toR);
  const x = Math.cos(a[0]*toR)*Math.sin(b[0]*toR) - Math.sin(a[0]*toR)*Math.cos(b[0]*toR)*Math.cos((b[1]-a[1])*toR);
  return (Math.atan2(y, x) / toR + 360) % 360;
}
const fmtD = m => m < 1000 ? Math.round(m) + " m" : (m/1000).toFixed(m < 10000 ? 2 : 1) + " km";
const compassName = d => ["N","NE","E","SE","S","SW","W","NW"][Math.round(d / 45) % 8];

function drawMarkers(){
  mkLayer.clearLayers();
  for(const m of allMarkers()){
    const icon = L.divIcon({className:"", html:'<div class="pin' + (m.shared ? " shared" : "") + (m.id === targetId ? " target" : "") + '"><span>' + esc(m.icon) + '</span></div>', iconSize:[34,34], iconAnchor:[17,40]});
    const mk = L.marker([m.lat, m.lng], {icon}).addTo(mkLayer);
    mk.on("click", ev => { L.DomEvent.stop(ev); openSheet("detail", m.id); });
  }
  updateNav();
}

function updateNav(){
  const nav = document.getElementById("nav");
  const t = findMarker(targetId);
  if(!t){ nav.hidden = true; navLine.setLatLngs([]); return; }
  nav.hidden = false;
  const dest = [t.lat, t.lng];
  if(!last){
    document.getElementById("navDist").textContent = t.name;
    document.getElementById("navSub").textContent = "Waiting for GPS…";
    navLine.setLatLngs([]);
    return;
  }
  const d = distM(last, dest), brg = bearing(last, dest);
  navLine.setLatLngs([last, dest]);
  const facing = compass != null ? compass : gpsCourse;
  const rot = facing != null ? brg - facing : brg;
  document.getElementById("arrow").style.transform = "rotate(" + rot + "deg)";
  document.getElementById("navDist").textContent = d < 15 ? "You're there" : fmtD(d);
  document.getElementById("navSub").textContent = t.icon + " " + t.name + " · " + compassName(brg) + " " + Math.round(brg) + "°" +
    (facing != null ? " · arrow points the way" : " · arrow points from north up");
}
document.getElementById("navStop").onclick = () => { targetId = null; saveMarkers(); drawMarkers(); };

function goTo(id){
  targetId = id; saveMarkers(); drawMarkers(); closeSheet(); startCompass();
  const t = findMarker(id);
  if(t && last){ setFollow(false); map.fitBounds(L.latLngBounds([last, [t.lat, t.lng]]), {paddingTopLeft:[40,300], paddingBottomRight:[40,240], maxZoom:17}); }
}

// Compass for the arrow (asks permission on iPhone)
let compassStarted = false;
function startCompass(){
  if(compassStarted) return;
  const handler = e => {
    if(e.webkitCompassHeading != null) compass = e.webkitCompassHeading;
    else if(e.absolute && e.alpha != null) compass = (360 - e.alpha) % 360;
    else return;
    updateNav();
  };
  const go = () => {
    compassStarted = true;
    addEventListener("deviceorientationabsolute", handler);
    addEventListener("deviceorientation", handler);
  };
  if(typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function"){
    DeviceOrientationEvent.requestPermission().then(r => { if(r === "granted") go(); }).catch(() => {});
  } else go();
}

// Bottom sheet: list, add, detail
let draft = null;
function closeSheet(){ sheet.hidden = true; draft = null; sheet.dataset.mode = ""; }
function openSheet(mode, arg){
  sheet.dataset.mode = mode;   // so other parts of the app know what this panel is showing
  if(typeof setPanel === "function") setPanel("");
  sheet.hidden = false;
  if(mode === "list"){
    const here = last;
    const rows = allMarkers().map(m => {
      const dist = here ? fmtD(distM(here, [m.lat, m.lng])) : "";
      return '<li><span class="ic">' + esc(m.icon) + '</span><span class="nm">' + esc(m.name) + '<small>' + dist + (m.shared ? (dist ? ' · ' : '') + 'party · ' + esc(m.by || "someone") : '') + '</small></span>' +
        '<button data-go="' + esc(m.id) + '">Go</button><button data-show="' + esc(m.id) + '">Show</button></li>';
    }).join("");
    sheet.innerHTML = '<h2>Markers <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
      '<div class="row"><button class="primary" id="markHere">Add marker at my location</button></div>' +
      '<p style="margin:0 0 8px;color:#555;font-size:14px">Or press and hold anywhere on the map to drop a marker there.</p>' +
      (rows ? '<ul class="mlist">' + rows + '</ul>' : '<p style="color:#555">No markers yet.</p>');
    sheet.querySelector("#markHere").onclick = () => {
      if(!last) return alertIn("No GPS fix yet.");
      openSheet("add", {lat:last[0], lng:last[1]});
    };
    sheet.querySelectorAll("[data-go]").forEach(b => b.onclick = () => goTo(b.dataset.go));
    sheet.querySelectorAll("[data-show]").forEach(b => b.onclick = () => {
      const m = findMarker(b.dataset.show); if(!m) return;
      setFollow(false); map.setView([m.lat, m.lng], Math.max(map.getZoom(), 16)); closeSheet();
    });
  } else if(mode === "add"){
    draft = {lat:arg.lat, lng:arg.lng, icon: Modes.hunt() ? ICONS[0] : "📍"};
    sheet.innerHTML = '<h2>New marker <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
      '<div class="icons">' + ICONS.map((ic, i) => !Modes.hunt() && HUNT_ICONS.includes(ic) ? "" : '<button data-i="' + i + '" title="' + esc(ICON_NAMES[ic]) + '"' + (ic === draft.icon ? ' class="sel"' : '') + '>' + ic + '</button>').join("") + '</div>' +
      '<p class="note" id="mKind" style="margin:-4px 0 8px;font-weight:600;color:#13242e">' + esc(ICON_NAMES[draft.icon]) + '</p>' +
      '<p class="warnnote" id="mBait" hidden></p>' +
      '<input type="text" id="mName" placeholder="Name or note (optional)" maxlength="60" autocomplete="off">' +
      (partyOn() ? '<label class="sw2"><input type="checkbox" id="mShare" checked> Share with my party</label>' : '<p class="note">Join a party (Party tab) to share markers with others.</p>') +
      '<p style="margin:0 0 10px;color:#555;font-size:14px">' + draft.lat.toFixed(5) + ', ' + draft.lng.toFixed(5) + '</p>' +
      '<div class="row"><button class="primary" id="mSave">Save</button><button id="mSaveGo">Save and go</button></div>';
    sheet.querySelectorAll(".icons button").forEach(b => b.onclick = () => {
      sheet.querySelectorAll(".icons button").forEach(x => x.classList.remove("sel"));
      b.classList.add("sel"); draft.icon = ICONS[+b.dataset.i];
      sheet.querySelector("#mKind").textContent = ICON_NAMES[draft.icon];
      baitNote(sheet.querySelector("#mBait"), draft);
    });
    const save = go => {
      const name = sheet.querySelector("#mName").value.trim() || ICON_NAMES[draft.icon] || "Marker";
      const m = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, icon: draft.icon, lat: draft.lat, lng: draft.lng, made: new Date().toLocaleString()};
      const share = sheet.querySelector("#mShare");
      if(share && share.checked) party.addMarker(m);
      else { markers.push(m); saveMarkers(); }
      drawMarkers();
      if(typeof huntMarkerAdded === "function") huntMarkerAdded(m);
      if(go) goTo(m.id); else closeSheet();
    };
    sheet.querySelector("#mSave").onclick = () => save(false);
    sheet.querySelector("#mSaveGo").onclick = () => save(true);
  } else if(mode === "detail"){
    const m = findMarker(arg); if(!m) return closeSheet();
    const dist = last ? fmtD(distM(last, [m.lat, m.lng])) + " away · " + compassName(bearing(last, [m.lat, m.lng])) : "";
    const onCrown = parcels.length && findParcel(m.lat, m.lng) ? "On crown land" : "Not on crown land";
    sheet.innerHTML = '<h2>' + esc(m.icon) + ' ' + esc(m.name) + ' <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
      '<p style="margin:0 0 10px;color:#555">' + esc(dist) + '<br>' + onCrown + '<br>' + m.lat.toFixed(5) + ', ' + m.lng.toFixed(5) + '<br>Added ' + esc(m.made || "") + (m.shared ? '<br>Shared with your party · added by ' + esc(m.by || "someone") : '') + '</p>' +
      '<p class="warnnote" id="mBait" hidden></p>' +
      '<div class="row"><button class="primary" id="dGo">' + (m.id === targetId ? "Going there" : "Go") + '</button><button id="dDel" class="danger">Delete</button></div>';
    baitNote(sheet.querySelector("#mBait"), m);
    sheet.querySelector("#dGo").onclick = () => goTo(m.id);
    const del = sheet.querySelector("#dDel");
    del.onclick = () => {
      if(del.dataset.sure){
        if(m.shared) party.delMarker(m.id);
        else markers = markers.filter(x => x.id !== m.id);
        if(targetId === m.id) targetId = null;
        saveMarkers(); drawMarkers(); closeSheet();
      } else { del.dataset.sure = 1; del.textContent = m.shared ? "Tap again: deletes for everyone" : "Tap again to delete"; }
    };
  }
  const c = sheet.querySelector("#shClose"); if(c) c.onclick = closeSheet;
}
function alertIn(msg){ sheet.dataset.mode = "alert"; sheet.hidden = false; sheet.innerHTML = '<h2>' + esc(msg) + ' <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>'; sheet.querySelector("#shClose").onclick = closeSheet; }

document.getElementById("mk").onclick = () => openSheet("list");
map.on("contextmenu", e => openSheet("add", {lat:e.latlng.lat, lng:e.latlng.lng}));
drawMarkers();
if(targetId) startCompass();

// ---------- Gold, tailings and old mine openings (Province of NS), stored on the phone ----------
var goldLayers = {gdist:L.layerGroup(), gocc:L.layerGroup(), gtail:L.layerGroup(), amo:L.layerGroup()};
const HIST_MAPS = "https://novascotia.ca/natr/meb/download/mg/ofm/htm/ofm_2009-001.asp";
const safeUrl = u => /^https:\/\//.test(u || "") ? u : null;
function popLink(u, text){ const v = safeUrl(u); return v ? '<br><a href="' + esc(v) + '" target="_blank" rel="noopener">' + text + '</a>' : ""; }
fetch("gold.geojson").then(r => r.json()).then(data => {
  const amoPts = [];
  for(const f of data.features){
    const p = f.properties;
    if(p.k === "district"){
      L.geoJSON(f, {style:{color:"#a16207", weight:2, fillColor:"#eab308", fillOpacity:0.3}})
        .bindPopup('<b>' + esc(p.n) + ' gold district</b><br>Historic gold mining area.' + popLink(HIST_MAPS, "Historic gold mining area maps (PDF, province)"))
        .addTo(goldLayers.gdist);
    } else if(p.k === "tail"){
      L.geoJSON(f, {style:{color:"#57534e", weight:1.5, fillColor:"#78716c", fillOpacity:0.5}})
        .bindPopup('<b>' + esc(p.n) + ' tailings</b><br>Old gold mill waste' + (p.d ? ' (' + esc(p.d) + ')' : '') + '.<br>Old gold tailings in Nova Scotia can hold arsenic and mercury. Don\'t pan or dig here, and wash up after contact.')
        .addTo(goldLayers.gtail);
    } else if(p.k === "occ"){
      const placer = /placer/i.test(p.s + " " + p.n);
      const big = placer || p.s === "Past Producer";
      L.circleMarker([f.geometry.coordinates[1], f.geometry.coordinates[0]], {radius: placer ? 8 : big ? 6 : 4.5,
        color:"#713f12", weight: placer ? 2.5 : 1.5, fillColor: placer ? "#facc15" : "#fde68a", fillOpacity:1})
        .bindPopup('<b>' + esc(p.n) + '</b><br>' + esc(p.s) + (placer ? ' (gold in stream gravels: the kind you pan)' : '') + '<br>Minerals: ' + esc(p.m) + '<br>' + esc(p.c) + ' County' + popLink(p.u, "Full provincial record"))
        .addTo(goldLayers.gocc);
    } else if(p.k === "amo"){
      amoPts.push(f);
    }
  }
  // thousands of mine openings: only draw them when zoomed in
  const amoAll = amoPts.map(f => { const p = f.properties;
    return L.circleMarker([f.geometry.coordinates[1], f.geometry.coordinates[0]], {radius:5, color:"#dc2626", weight:2.5, fillColor:"#fff", fillOpacity:1})
      .bindPopup('<b>Old mine ' + esc((p.o || "opening").toLowerCase()) + '</b><br>' + esc(p.n) + (p.c ? ' · ' + esc(p.c) : '') + '<br>Hazard: ' + esc(p.h || "not rated") + (p.w ? ' · flooded' : '') + '<br>Stay well back: old shafts can collapse at the edges.' + popLink(p.u, "Provincial record")); });
  function amoShow(){
    goldLayers.amo.clearLayers();
    if(map.getZoom() < 12) return;
    const b = map.getBounds().pad(0.2);
    for(const m of amoAll) if(b.contains(m.getLatLng())) goldLayers.amo.addLayer(m);
  }
  map.on("moveend", amoShow); amoShow();
  for(const k in goldLayers) applyLayer(k);
}).catch(() => {});

// ---------- Weather from Environment and Climate Change Canada (MSC GeoMet, free incl. commercial use, with credit) ----------
// One request returns a small grid of the HRDPS 2.5 km model for a box, as an ASCII grid (rows from north to south).
// Returned south-first so index = row * nx + col with row 0 at the south edge.
// A failure comes back as an Error whose .kind says what went wrong:
//   "timeout" (no answer in time), "network" (couldn't reach the service), "server" (it answered with an error).
// Grids come through the app's own free Cloudflare worker first (it fetches from Environment Canada and caches each
// grid for 15 minutes); if that fails, the phone asks Environment Canada directly.
const wxProxy = Promise.race([
  fetch("config.json", {cache:"no-cache"}).then(r => r.json())
    .then(c => (c && /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost):)/.test(c.store || "")) ? c.store.replace(/\/$/, "") : ""),
  new Promise(r => setTimeout(() => r(""), 5000))
]).catch(() => "");
// hour (optional): a forecast hour in UTC, written like 2026-12-18T21. Left out, ECCC gives the current hour.
async function ecGrid(field, s, w, n, e, nx, ny, hour){
  const time = hour ? "&TIME=" + hour + ":00:00Z" : "";
  const direct = "https://geo.weather.gc.ca/geomet?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=HRDPS.CONTINENTAL_" + field +
    "&SUBSETTINGCRS=EPSG:4326&SUBSET=x(" + w.toFixed(4) + "," + e.toFixed(4) + ")&SUBSET=y(" + s.toFixed(4) + "," + n.toFixed(4) +
    ")" + time + "&OUTPUTCRS=EPSG:4326&SCALESIZE=x(" + nx + "),y(" + ny + ")&FORMAT=image/x-aaigrid";
  const base = await wxProxy;
  const viaWorker = base ? base + "/wx?f=" + field + "&s=" + s.toFixed(4) + "&w=" + w.toFixed(4) + "&n=" + n.toFixed(4) + "&e=" + e.toFixed(4) + "&nx=" + nx + "&ny=" + ny + (hour ? "&h=" + hour : "") : "";
  const urls = viaWorker ? [viaWorker, direct] : [direct, direct];
  // A failed request moves straight on to the next source. If a request stalls with no answer in 12 s, the next one
  // goes out anyway and the first good answer wins. Everything is given up after 40 s.
  const res = await new Promise(resolve => {
    const acs = []; let done = false, pending = 0, next = 0, sawServerError = false;
    const timers = [];
    const finish = v => { if(done) return; done = true; timers.forEach(clearTimeout); acs.forEach(a => a.abort()); resolve(v); };
    const tryOnce = () => {
      if(done || next >= urls.length) return false;
      const url = urls[next++];
      const ac = new AbortController(); acs.push(ac); pending++;
      fetch(url, {signal:ac.signal, cache:"no-store"})
        .then(r => r.ok ? r.text() : (sawServerError = true, ""))
        .then(x => { if(x.includes("ncols")) finish({t:x}); else if(x) sawServerError = true; })
        .catch(() => {})
        .finally(() => { pending--; if(done) return; if(!tryOnce() && pending === 0) finish({kind: sawServerError ? "server" : "network"}); });
      return true;
    };
    tryOnce();
    timers.push(setTimeout(() => { if(!done) tryOnce(); }, 12000));
    timers.push(setTimeout(() => finish({kind: sawServerError ? "server" : "timeout"}), 40000));
  });
  const fail = kind => { const er = new Error(kind); er.kind = kind; return er; };
  if(!res.t) throw fail(res.kind);
  const t = res.t, at = t.indexOf("ncols");
  let nodata = null; const vals = [];
  for(const line of t.slice(at).split(/\r?\n/)){
    if(line.startsWith("--")) break;
    const parts = line.trim().split(/\s+/);
    if(!parts[0]) continue;
    if(/^[a-z_]/i.test(parts[0])){ if(/nodata/i.test(parts[0])) nodata = +parts[1]; continue; }
    for(const v of parts) vals.push(+v);
  }
  if(vals.length < nx * ny) throw fail("server");
  const out = [];
  for(let row = ny - 1; row >= 0; row--) for(let col = 0; col < nx; col++){ const v = vals[row * nx + col]; out.push(v === nodata || !isFinite(v) ? null : v); }
  return out;
}

// ---------- Wind: animated streaks (Environment Canada HRDPS model) ----------
// Wind for all of Nova Scotia is fetched in the background as soon as the app opens, whether the layer is on or not,
// kept on the phone (so it's there at once, and offline), and refreshed every 30 minutes while the app is open
// and each time wind is turned on. A failed fetch is retried after 30 s, 1, 2, 5, then every 10 minutes.
var windLayer = (() => {
  const cv = document.getElementById("windCanvas"), chip = document.getElementById("windChip");
  const ctx = cv.getContext("2d");
  // one grid for all of Nova Scotia (0.1° ≈ 10 km), so panning never waits on a download and it all works offline
  const G = {lat0:43.4, lng0:-66.4, step:0.1, nLat:37, nLng:68};
  const REFRESH = 30 * 60000, TOGGLE_FRESH = 2 * 60000;
  const BACKOFF = [30000, 60000, 120000, 300000, 600000];
  let field = null, on = false, raf = null, parts = [], dpr = 1;
  let fetching = false, fails = 0, lastErr = null, nextTry = 0, timer = null;
  try{ field = JSON.parse(localStorage.getItem("windField3") || "null"); }catch(e){}
  if(field && (!field.sp || field.sp.length !== G.nLat * G.nLng || typeof field.t !== "number")) field = null;
  const saveField = () => { try{ localStorage.setItem("windField3", JSON.stringify(field)); }catch(e){} };
  const colorFor = k => k < 10 ? "#7dd3fc" : k < 20 ? "#4ade80" : k < 30 ? "#facc15" : k < 45 ? "#f97316" : "#dc2626";
  const visible = () => document.visibilityState === "visible";

  // when the next fetch is due: a retry after a failure, otherwise 30 minutes after the last good one
  function schedule(){
    clearTimeout(timer); timer = null;
    if(fetching || !visible() || !navigator.onLine) return;
    const due = fails ? nextTry : field ? field.t + REFRESH : 0;
    timer = setTimeout(() => load(false), Math.max(0, due - Date.now()));
  }
  async function load(force){
    if(fetching) return;
    if(!navigator.onLine){ lastErr = "offline"; showChip(); return; }   // picked up again by the "online" event
    if(!force && !fails && field && Date.now() - field.t < REFRESH){ schedule(); return; }
    clearTimeout(timer); timer = null;
    fetching = true; showChip();
    try{
      // grid cells centred on the points (speeds come in m/s; shown in km/h). Speed and direction first, gusts after.
      const hs = G.step / 2, box = [G.lat0 - hs, G.lng0 - hs, G.lat0 + (G.nLat - 1) * G.step + hs, G.lng0 + (G.nLng - 1) * G.step + hs];
      const get = f => ecGrid(f, ...box, G.nLng, G.nLat);
      const [ws, wd] = await Promise.all([get("WSPD"), get("WD")]);
      const sp = ws.map(v => (v || 0) * 3.6), dr = wd.map(v => v || 0);
      const gu = field && field.gu && field.gu.length === sp.length ? field.gu : sp.slice();
      const f = {t:Date.now(), sp, dr, gu};
      field = f; saveField();
      fails = 0; lastErr = null;
      get("WGE").then(wg => { if(field !== f) return; f.gu = wg.map((v, i) => v == null ? sp[i] : v * 3.6); saveField(); showChip(); }).catch(() => {});
    }catch(e){
      lastErr = (e && e.kind) || "network";
      if(!navigator.onLine) lastErr = "offline";
      fails++;
      nextTry = Date.now() + BACKOFF[Math.min(fails - 1, BACKOFF.length - 1)];
    }
    fetching = false;
    schedule(); showChip();
  }
  // wind at a point: returns {k: km/h, u, v (toward east / north, km/h), g: gusts}
  function at(lat, lng){
    if(!field) return null;
    const fy = (lat - G.lat0) / G.step, fx = (lng - G.lng0) / G.step;
    if(fx < 0 || fy < 0 || fx > G.nLng - 1 || fy > G.nLat - 1) return null;
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, G.nLng - 1), y1 = Math.min(y0 + 1, G.nLat - 1), tx = fx - x0, ty = fy - y0;
    const uv = (y, x) => { const i = y * G.nLng + x, s = field.sp[i], a = (field.dr[i] + 180) * Math.PI / 180; return [s * Math.sin(a), s * Math.cos(a), field.gu[i]]; };
    const a = uv(y0, x0), b = uv(y0, x1), c = uv(y1, x0), d = uv(y1, x1);
    const mix = n => (a[n] * (1 - tx) + b[n] * tx) * (1 - ty) + (c[n] * (1 - tx) + d[n] * tx) * ty;
    const u = mix(0), v = mix(1);
    return {u, v, k:Math.hypot(u, v), g:mix(2), from:(Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360};
  }
  const age = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.floor(m / 60) + " h " + (m % 60 ? m % 60 + " min " : "") + "ago" : Math.floor(m / 1440) + " days ago"; };
  const wait = () => { const s = Math.max(0, Math.round((nextTry - Date.now()) / 1000)); return s < 60 ? s + " s" : Math.round(s / 60) + " min"; };
  const why = () => lastErr === "server" ? "Environment Canada's wind service sent back an error"
    : lastErr === "timeout" ? "Environment Canada didn't answer in time" : "Couldn't reach Environment Canada";
  function showChip(){
    if(!on){ chip.hidden = true; return; }
    chip.hidden = false;
    if(!field){
      chip.textContent = lastErr === "offline" || !navigator.onLine ? "No wind data yet: needs signal once"
        : fetching ? (fails ? "Asking Environment Canada for wind again (try " + (fails + 1) + ")…" : "Getting wind from Environment Canada…")
        : fails ? why() + ". Trying again in " + wait() + "." : "Getting wind from Environment Canada…";
      return;
    }
    const here = last ? at(last[0], last[1]) : null;
    let s = here ? "Wind at your location: " + Math.round(here.k) + " km/h from " + compassName(here.from) + " · gusts " + Math.round(here.g) + " · updated " + age(field.t)
      : "Wind updated " + age(field.t);
    if(fetching) s += " · updating…";
    else if(lastErr === "offline" || !navigator.onLine) s += " · no signal, showing saved wind";
    else if(fails) s += " · update failed, trying again in " + wait();
    chip.textContent = s;
  }
  function resize(){
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }
  function seed(){
    const n = Math.round(innerWidth * innerHeight / 450);
    parts = Array.from({length:n}, () => ({x:Math.random() * innerWidth, y:Math.random() * innerHeight, age:Math.random() * 80}));
    ctx.clearRect(0, 0, innerWidth, innerHeight);
  }
  function frame(){
    raf = requestAnimationFrame(frame);
    if(!field) return;
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = "rgba(0,0,0,0.9)"; ctx.fillRect(0, 0, innerWidth, innerHeight);
    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = 1.6; ctx.lineCap = "round";
    const K = 0.045;   // screen pixels per frame per km/h, the same at every zoom like Windy
    for(const p of parts){
      const ll = map.containerPointToLatLng([p.x, p.y]);
      const w = at(ll.lat, ll.lng);
      p.age++;
      if(!w || p.age > 90){ p.x = Math.random() * innerWidth; p.y = Math.random() * innerHeight; p.age = 0; continue; }
      const nx = p.x + w.u * K, ny = p.y - w.v * K;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny);
      ctx.lineWidth = 3; ctx.strokeStyle = "rgba(15,23,42,0.3)"; ctx.stroke();   // dark edge so streaks show on light maps
      ctx.lineWidth = 1.8; ctx.strokeStyle = colorFor(w.k); ctx.stroke();
      p.x = nx; p.y = ny;
      if(p.x < 0 || p.y < 0 || p.x > innerWidth || p.y > innerHeight){ p.x = Math.random() * innerWidth; p.y = Math.random() * innerHeight; p.age = 0; }
    }
  }
  function start(){ if(raf == null && on && visible()){ resize(); raf = requestAnimationFrame(frame); } }
  function stop(){ if(raf != null){ cancelAnimationFrame(raf); raf = null; } ctx.clearRect(0, 0, innerWidth, innerHeight); }
  map.on("movestart zoomstart", () => ctx.clearRect(0, 0, innerWidth, innerHeight));
  map.on("moveend", showChip);
  addEventListener("resize", () => { if(on) resize(); });
  // phones pause timers in the background: on coming back, fetch at once if wind is 30 minutes old or a retry is due
  document.addEventListener("visibilitychange", () => {
    if(visible()){ if(on) start(); load(false); }
    else { clearTimeout(timer); timer = null; stop(); }
  });
  addEventListener("online", () => { if(fails) nextTry = Date.now(); if(lastErr === "offline") lastErr = null; load(false); });
  addEventListener("offline", showChip);
  setInterval(() => { if(on && visible()) showChip(); }, 15000);   // keeps the age and the retry countdown current
  setTimeout(() => load(false), 0);   // fetch in the background as soon as the app opens
  return {
    set(v){
      const was = on; on = !!v; cv.hidden = !on;
      if(on){
        start();
        // turning wind on asks for fresh wind (unless it arrived in the last 2 minutes); a pending retry happens now
        if(!was && (fails || !field || Date.now() - field.t > TOGGLE_FRESH)) load(true);
      } else stop();
      showChip();
    },
    at,
    _state: () => ({field, fetching, fails, lastErr, nextTry, on})   // for testing
  };
})();

// ---------- Hunting party: share live locations and shooting direction ----------
// Messages go through the app's own party relay (the marker worker's /live, on free Cloudflare),
// end-to-end encrypted with the party code, so the relay (or anyone else) can't read positions.
// Needs cell signal to send or receive.
var party = (() => {
  // fun map icons people pick for themselves (drawn in a 32x32 box)
  // full-body people standing on the map, each with a fun detail (drawn in a 24 x 48 box, feet at the bottom)
  const FIG = (jacket, pants, extra, top) =>
    '<ellipse cx="12" cy="46.2" rx="6.5" ry="1.7" fill="#000" opacity=".28"/>' +
    '<rect x="8.3" y="29" width="3.3" height="15" rx="1" fill="' + pants + '"/><rect x="12.4" y="29" width="3.3" height="15" rx="1" fill="' + pants + '"/>' +
    '<rect x="7.8" y="42.6" width="4.2" height="2.8" rx="1" fill="#3b2a1a"/><rect x="12" y="42.6" width="4.2" height="2.8" rx="1" fill="#3b2a1a"/>' +
    '<rect x="4.9" y="15.4" width="2.6" height="12.5" rx="1.3" fill="' + jacket + '"/><rect x="16.5" y="15.4" width="2.6" height="12.5" rx="1.3" fill="' + jacket + '"/>' +
    '<circle cx="6.2" cy="28.4" r="1.3" fill="#e9b893"/><circle cx="17.8" cy="28.4" r="1.3" fill="#e9b893"/>' +
    '<path d="M7 17.2c0-2.4 1.6-3.8 3.6-3.8h2.8c2 0 3.6 1.4 3.6 3.8V31H7z" fill="' + jacket + '"/>' + (extra || "") +
    '<path d="M7 17.2c0-2.4 1.6-3.8 3.6-3.8h2.8c2 0 3.6 1.4 3.6 3.8V31H7z" fill="url(#avBody)"/>' +
    '<rect x="10.8" y="11.6" width="2.4" height="2.4" fill="#d9a27c"/>' +
    '<circle cx="12" cy="8.6" r="4.2" fill="#f1c7a3"/><circle cx="12" cy="8.6" r="4.2" fill="url(#avHead)"/>' + (top || "");
  const AVATARS = [
    {n:"Blaze cap", svg:FIG("#f97316", "#4b5563", '<path d="M7 22h10v1.4H7z" fill="#fde68a" opacity=".8"/>',
      '<path d="M7.7 7.8c0-3 1.9-4.6 4.3-4.6s4.3 1.6 4.3 4.6z" fill="#ea580c"/><path d="M15.4 7.1h4c0 .9-.7 1.4-1.6 1.4h-2.4z" fill="#c2410c"/><ellipse cx="10.6" cy="4.9" rx="1.6" ry=".7" fill="#fff" opacity=".45"/>')},
    {n:"Antlers", svg:FIG("#4d7c0f", "#78350f", "",
      '<path d="M9.6 5.2 7.6 .9M8.4 2.6 5.8 2.2M14.4 5.2l2-4.3M15.6 2.6l2.6-.4M8.7 3.9 7 3.4M15.3 3.9l1.7-.5" stroke="#7c4a1e" stroke-width="1.3" stroke-linecap="round" fill="none"/>')},
    {n:"Toque", svg:FIG("#1d4ed8", "#1f2937", "",
      '<path d="M7.9 7.4c0-3.4 1.8-5 4.1-5s4.1 1.6 4.1 5z" fill="#dc2626"/><rect x="7.6" y="6.4" width="8.8" height="1.8" rx=".8" fill="#fff"/><circle cx="12" cy="1.8" r="1.5" fill="#fff"/>')},
    {n:"Cowboy hat", svg:FIG("#92400e", "#1e3a8a", '<path d="M11.2 14v8M12.8 14v8" stroke="#fde68a" stroke-width=".5"/>',
      '<path d="M4.6 6.9c2.4 1.2 12.4 1.2 14.8 0-.8 1.5-2.4 2-4.6 2H9.2c-2.2 0-3.8-.5-4.6-2z" fill="#78350f"/><path d="M9.2 7.1c0-2.9.8-4.5 1.9-4.5.6 0 .6.6.9.6s.3-.6.9-.6c1.1 0 1.9 1.6 1.9 4.5z" fill="#92400e"/>')},
    {n:"Camo", svg:FIG("#65a30d", "#3f6212", '<circle cx="9.5" cy="18" r="1.3" fill="#3f6212"/><circle cx="14.2" cy="21" r="1.5" fill="#854d0e"/><circle cx="10.8" cy="25.5" r="1.2" fill="#1a2e05"/><circle cx="14.5" cy="27.6" r="1" fill="#3f6212"/>',
      '<path d="M6.6 8.2h10.8l-1.6-5H8.2z" fill="#65a30d"/><circle cx="9.6" cy="5.4" r="1" fill="#3f6212"/><circle cx="14" cy="4.8" r=".9" fill="#854d0e"/><circle cx="12.4" cy="7" r=".8" fill="#1a2e05"/>')},
    {n:"Bearded", svg:FIG("#b91c1c", "#1f2937", '<path d="M7 19.5h10M7 24h10M10 14v17M14 14v17" stroke="#111" stroke-width=".7" opacity=".55"/>',
      '<path d="M8.1 9.2c.3 3.3 1.8 5 3.9 5s3.6-1.7 3.9-5c-.9 1-2.3 1.3-3.9 1.3s-3-.3-3.9-1.3z" fill="#7c2d12"/><path d="M7.9 7.2c0-3 1.8-4.6 4.1-4.6s4.1 1.6 4.1 4.6z" fill="#374151"/>')},
    {n:"Headlamp", svg:FIG("#0f766e", "#374151", "",
      '<rect x="7.7" y="5.8" width="8.6" height="1.6" rx=".8" fill="#111827"/><circle cx="12" cy="6.6" r="1.6" fill="#fde047" stroke="#111827" stroke-width=".6"/><path d="M13.4 5.6 19.5 3.6M13.4 7.6l6.1 2" stroke="#fde047" stroke-width=".9" opacity=".9"/>')},
    {n:"Ball cap", svg:FIG("#6b7280", "#1e40af", '<path d="M9 13.6c0 1.4 1.3 2.2 3 2.2s3-.8 3-2.2" fill="none" stroke="#4b5563" stroke-width=".8"/>',
      '<path d="M7.8 7.6c0-3 1.8-4.5 4.2-4.5s4.2 1.5 4.2 4.5z" fill="#16a34a"/><path d="M7.9 7c-1.5 0-3 .4-3.5 1.1h3.6z" fill="#15803d"/>')}
  ];
  const avatarSvg = (i, h) => { h = h || 48; return '<svg viewBox="0 0 24 48" width="' + Math.round(h / 2) + '" height="' + h + '">' + (AVATARS[i] || AVATARS[0]).svg + '</svg>'; };

  const COLORS = ["#16a34a","#9333ea","#0891b2","#db2777","#ca8a04","#4f46e5"];
  let st = {code:"", name:"", share:true, dir:null, id:"", av:0, spread:15, saved:null};
  let gameHook = null, huntHook = null, gen = 0;   // gen changes whenever you join, leave or switch parties
  try{ Object.assign(st, JSON.parse(localStorage.getItem("party") || "{}")); }catch(e){}
  if(!st.id) st.id = Math.random().toString(36).slice(2, 10);
  const save = () => { try{ localStorage.setItem("party", JSON.stringify(st)); }catch(e){} };
  // people who joined but haven't sent a spot (location off, blocked or still finding GPS): id -> {n, av, t, why}.
  // Listed in the party panel only; nothing goes on the map without a spot.
  const here = {};
  const members = {};           // id -> {n, lat, lng, acc, dir, t}; kept on the phone so they stay put offline
  let preview = null, previewSpread = 15, previewLocked = false;   // direction and width being adjusted right now (not saved yet)
  // shared markers, kept per party code on every phone (so they survive leaving and rejoining),
  // synced through the relay: new members ask, anyone online answers with the full set
  let pm = {}, outbox = [], lastSnapSeen = 0, snapTimer = null, lastStoreSync = 0, lastRecv = 0;
  const pmKey = () => "partyMarkers:" + st.code;
  // the party's name travels with its markers (same encryption, same permanent storage); recent parties stay on this phone
  const loadRecent = () => { try{ return JSON.parse(localStorage.getItem("partyRecent") || "[]"); }catch(e){ return []; } };
  const partyName = () => (pm._name && !pm._name.del && pm._name.name) || (loadRecent().find(x => x.code === st.code) || {}).name || "Party " + st.code.slice(0, 4);
  const saveRecent = l => { try{ localStorage.setItem("partyRecent", JSON.stringify(l.slice(0, 50))); }catch(e){} };
  function remember(){
    if(!st.code) return;
    const all = loadRecent(), had = all.find(x => x.code === st.code), l = all.filter(x => x.code !== st.code);
    const synced = pm._name && !pm._name.del && pm._name.name;   // the party's own name wins over a label typed when adding it
    l.unshift({code:st.code, name:synced || (had && had.name) || partyName(), last:Date.now()}); saveRecent(l);
  }
  function rename(n){
    n = n.trim().slice(0, 40); if(!n || !st.code) return;
    const x = {id:"_name", meta:"name", name:n, t:Date.now()};
    mergeMarker(x); outbox.push(pm._name); savePm(); remember(); flush();
  }
  function loadPm(){ try{ const o = JSON.parse(localStorage.getItem(pmKey()) || "{}"); pm = o.m || {}; outbox = o.q || []; }catch(e){ pm = {}; outbox = []; } }
  function savePm(){ try{ localStorage.setItem(pmKey(), JSON.stringify({m:pm, q:outbox})); }catch(e){} }
  function mergeMarker(x){
    if(!x || typeof x.id !== "string" || typeof x.t !== "number") return false;
    const cur = pm[x.id];
    if(cur && cur.t >= x.t) return false;
    if(x.del){ pm[x.id] = {id:x.id, del:true, t:x.t}; return true; }
    if(x.meta === "name"){ pm[x.id] = {id:x.id, meta:"name", name:String(x.name || "").slice(0, 40), t:x.t}; if(x.id === "_name") remember(); return true; }
    if(typeof x.lat !== "number" || typeof x.lng !== "number") return false;
    pm[x.id] = {id:x.id, name:String(x.name || "Marker").slice(0, 60), icon:String(x.icon || "📍").slice(0, 4), lat:x.lat, lng:x.lng, by:String(x.by || "").slice(0, 30), made:String(x.made || "").slice(0, 40), t:x.t};
    return true;
  }
  // send one sealed message to everyone in the party, through the app's own relay
  async function publish(body, ms){
    await storeReady;
    if(!STORE){ const e = new Error("no relay"); e.status = "setup"; throw e; }
    const r = await fetch(STORE + "/live/" + topic, {method:"POST", headers:{"Content-Type":"text/plain", "X-Party-Key":storeKey}, body, signal: AbortSignal.timeout(ms || 10000)});
    if(!r.ok){ const e = new Error(r.status); e.status = r.status; throw e; }
    pubOkAt = Date.now();
  }
  async function post(obj){
    if(!navigator.onLine || !key) throw new Error("offline");
    await publish(await seal(obj));
  }
  let clearGen = 0;    // bumps when you take yourself off the map, so a location send already under way is dropped
  const gone = {};     // party member id -> time they left, so a late, older location can't bring them back
  // permanent storage (free Cloudflare Worker); its address comes from config.json once deployed
  let STORE = "";
  const storeReady = fetch("config.json", {cache:"no-cache"}).then(r => r.json()).then(c => { STORE = (c && /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost):)/.test(c.store || "")) ? c.store.replace(/\/$/, "") : ""; }).catch(() => {});
  async function storePut(list){
    const k = key, tp = topic, sk = storeKey;   // the party this upload belongs to, even if you switch mid-way
    await storeReady;
    if(!STORE || !list.length || !k) return;
    const e = [];
    for(const x of list) e.push({id:x.id, t:x.t, b: await seal(x, k)});
    const r = await fetch(STORE + "/m/" + tp, {method:"POST", headers:{"Content-Type":"application/json", "X-Party-Key":sk}, body: JSON.stringify({e})});
    if(!r.ok) throw new Error(r.status);
  }
  async function storeSync(){
    await storeReady;
    if(!STORE || !key || !navigator.onLine) return;
    const g = gen, k = key;
    try{
      const r = await fetch(STORE + "/m/" + topic, {cache:"no-store", headers:{"X-Party-Key":storeKey}});
      if(!r.ok || g !== gen) return;
      const j = await r.json(), server = j.e || {};
      if(g !== gen) return;
      let ch = false;
      for(const id in server){
        const cur = pm[id];
        if(cur && cur.t >= server[id].t) continue;
        let x = null; try{ x = await open(server[id].b, k); }catch(e){}
        if(g !== gen) return;   // switched parties while this was loading: drop it
        ch = mergeMarker(x) || ch;
      }
      if(ch){ savePm(); drawMarkers(); renameShown(); }
      // anything this phone has that the store is missing (or has older): upload it
      const missing = Object.values(pm).filter(x => !server[x.id] || server[x.id].t < x.t);
      for(let i = 0; i < missing.length; i += 100) await storePut(missing.slice(i, i + 100));
      lastStoreSync = Date.now();
    }catch(e){}
  }
  async function flush(){
    const g = gen;
    while(outbox.length && g === gen){
      const item = outbox[0];
      try{
        await post({mk: item, id: st.id, t: Date.now()}); if(g !== gen) return;
        await storePut([item]); if(g !== gen) return;
        if(outbox[0] === item) outbox.shift(); savePm();
      }catch(e){ return; }
    }
  }
  async function sendSnap(){
    const list = Object.values(pm).filter(x => !x.del || Date.now() - x.t < 30 * 86400000);
    if(!list.length) return;
    for(let i = 0; i < list.length; i += 40){ try{ await post({snap: list.slice(i, i + 40), id: st.id, t: Date.now()}); }catch(e){ return; } }
  }
  let lastHeard = 0, pending = false;
  // why the last location send failed: "offline", "unreachable" (online, but the relay didn't answer), "busy" (429) or an HTTP code
  let sendErr = "", listenErrAt = 0, pubOkAt = 0;
  try{
    const saved = JSON.parse(localStorage.getItem("partyMembers") || "{}");
    for(const id in saved.m || {}) if(Date.now() - saved.m[id].t < 12 * 3600000) members[id] = saved.m[id];
    for(const id in saved.p || {}) if(Date.now() - saved.p[id].t < 12 * 3600000) here[id] = saved.p[id];
    lastHeard = saved.h || 0;
  }catch(e){}
  // party members' last spots stay on this phone for 12 hours at most
  const saveMembers = () => { try{ const cut = Date.now() - 12 * 3600000, m = {};
    for(const id in members) if(members[id].t >= cut) m[id] = members[id];
    const p = {}; for(const id in here) if(here[id].t >= cut) p[id] = here[id];
    localStorage.setItem("partyMembers", JSON.stringify({m, p, h:lastHeard})); }catch(e){} };
  const layer = L.layerGroup().addTo(map);
  let key = null, storeKey = "", topic = "", lastSent = null, lastSentAt = 0, sendTimer = null;

  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function setup(){
    const enc = new TextEncoder();
    const h = await crypto.subtle.digest("SHA-256", enc.encode("ns-crown-party:" + st.code));
    topic = "nscl_" + Array.from(new Uint8Array(h)).slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join("");
    const base = await crypto.subtle.importKey("raw", enc.encode(st.code), "PBKDF2", false, ["deriveKey", "deriveBits"]);
    key = await crypto.subtle.deriveKey({name:"PBKDF2", salt:enc.encode("ns-crown-land-map"), iterations:100000, hash:"SHA-256"},
      base, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
    // a second secret from the code, separate from the encryption key: the marker backup only hands a party's
    // (encrypted) markers to phones that can show it, and never sees the code or the key
    const sk = await crypto.subtle.deriveBits({name:"PBKDF2", salt:enc.encode("ns-hunting-store-key"), iterations:100000, hash:"SHA-256"}, base, 256);
    storeKey = btoa(String.fromCharCode(...new Uint8Array(sk))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function seal(obj, k){
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({name:"AES-GCM", iv}, k || key, new TextEncoder().encode(JSON.stringify(obj)));
    return b64(iv) + "." + b64(ct);
  }
  async function open(text, k){
    const [iv, ct] = text.split(".");
    const pt = await crypto.subtle.decrypt({name:"AES-GCM", iv:unb64(iv)}, k || key, unb64(ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  function colorFor(id){ let h = 0; for(const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; }
  function wedge(lat, lng, dir, lenM, spread){
    const pts = [[lat, lng]];
    for(let a = dir - spread; a <= dir + spread + 0.01; a += spread / 4){
      const r = a * Math.PI / 180, dLat = lenM * Math.cos(r) / 111320, dLng = lenM * Math.sin(r) / (111320 * Math.cos(lat * Math.PI / 180));
      pts.push([lat + dLat, lng + dLng]);
    }
    return pts;
  }
  const dms = (v, pos, neg) => { const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60), sec = ((a - d) * 60 - m) * 60;
    return d + "° " + m + "′ " + sec.toFixed(1) + "″ " + (v >= 0 ? pos : neg); };
  function infoHtml(m, isMe){
    const rows = [];
    rows.push("<b>" + esc(m.n) + "</b>" + (isMe ? " (you)" : ""));
    rows.push("Updated " + ago(m.t) + (Date.now() - m.t > 5 * 60000 ? " · last known spot" : ""));
    rows.push(m.lat.toFixed(5) + ", " + m.lng.toFixed(5));
    rows.push(dms(m.lat, "N", "S") + " · " + dms(m.lng, "E", "W"));
    if(m.acc) rows.push("GPS accuracy ± " + Math.round(m.acc) + " m");
    rows.push("Elevation: " + (m.alt != null ? Math.round(m.alt) + " m (GPS)" : m.el != null ? "about " + Math.round(m.el) + " m (terrain data)" : "not reported (needs GPS altitude or signal)"));
    rows.push("Temperature: " + (m.tc != null ? Math.round(m.tc) + " °C" + (m.w != null ? " · wind " + Math.round(m.w) + " km/h from " + compassName(m.wd || 0) : "") : "no reading (needs signal)"));
    if(m.spd != null && m.spd > 0.5) rows.push("Moving " + (m.spd * 3.6).toFixed(1) + " km/h");
    if(m.dir != null) rows.push("Shooting toward " + compassName(m.dir) + " " + Math.round(m.dir) + "°" + (m.sp ? " (" + Math.round(m.sp * 2) + "° wide)" : ""));
    if(!isMe && last) rows.push(fmtD(distM(last, [m.lat, m.lng])) + " " + compassName(bearing(last, [m.lat, m.lng])) + " of you");
    const dz = typeof deerZoneAt === "function" ? deerZoneAt(m.lat, m.lng) : null;
    const cr = parcels.length ? (findParcel(m.lat, m.lng) ? "On crown land" : "Not on crown land") : "";
    if(cr || dz) rows.push([cr, dz ? "Deer zone " + dz : ""].filter(Boolean).join(" · "));
    return rows.join("<br>");
  }
  function myInfo(){
    if(!last) return "Waiting for GPS…";
    const f = lastFix || {};
    refreshTemp();
    return infoHtml({n: st.name || "You", lat:last[0], lng:last[1], acc:f.acc, alt:f.alt, spd:f.spd, dir: st.code ? st.dir : null, t: f.t || Date.now(),
      tc: temp ? temp.c : null, w: temp ? temp.w : null, wd: temp ? temp.wd : null, el: temp ? temp.el : null}, true);
  }
  // Shooting arc warnings. Uses each member's last known spot, so it keeps working with no signal.
  const ARC_M = 400;   // same length as the wedge drawn on the map
  const inArc = (from, dir, spread, pt) => {
    const d = distM(from, pt); if(d > ARC_M || d < 3) return false;
    const off = Math.abs(((bearing(from, pt) - dir) % 360 + 540) % 360 - 180);
    return off <= spread;
  };
  function arcCheck(){
    const keys = new Set(), inMine = [];
    if(st.code && last){
      const myDir = preview != null ? preview : st.dir, mySp = preview != null ? previewSpread : st.spread;
      for(const [id, m] of Object.entries(members)){
        if(id === st.id) continue;
        const who = m.n || "Someone", pt = [m.lat, m.lng], d = distM(last, pt);
        const age = Date.now() - m.t, when = age > 5 * 60000 ? "Last known spot, " + ago(m.t) + "." : "Live.";
        if(m.dir != null && inArc(pt, m.dir, m.sp || 15, last)){
          keys.add("arc:in:" + id);
          setAlert("arc:in:" + id, "You're in " + who + "'s shooting arc", who + " is " + fmtD(d) + " " + compassName(bearing(last, pt)) + " of you, aiming " + compassName(m.dir) + ". " + when);
        }
        if(myDir != null && inArc(last, myDir, mySp, pt)){
          keys.add("arc:out:" + id);
          setAlert("arc:out:" + id, who + " is in your shooting arc", fmtD(d) + " " + compassName(bearing(last, pt)) + " of you. " + when);
          inMine.push(who + " (" + fmtD(d) + ")");
        }
      }
    }
    const aw = document.getElementById("aimWarn");   // shown on the aiming card, which covers the warnings
    if(aw){ aw.textContent = inMine.length ? "In this arc: " + inMine.join(", ") : ""; aw.hidden = !inMine.length; }
    clearAlerts("arc:", keys);
  }
  function draw(){
    arcCheck();
    layer.clearLayers();
    const now = Date.now();
    const all = Object.entries(members);
    if(st.code && st.saved){
      // where your party sees you: your icon at the last spot you sent, with your saved direction
      all.push([st.id, {n: "You", lat:st.saved.lat, lng:st.saved.lng, dir: preview == null ? st.dir : null, sp:st.spread, av:st.av, t:st.saved.t, me:true}]);
    } else if(last && preview == null && st.dir != null){
      all.push([st.id, {n: "You", lat:last[0], lng:last[1], dir:st.dir, sp:st.spread, t:now, me:true, noIcon:true}]);
    }
    if(last && preview != null){
      L.polygon(wedge(last[0], last[1], preview, 400, previewSpread), previewLocked
        ? {interactive:false, color:"#ea580c", weight:2.5, fillColor:"#f97316", fillOpacity:0.4}
        : {interactive:false, color:"#dc2626", weight:2.5, dashArray:"6 5", fillColor:"#f97316", fillOpacity:0.4}).addTo(layer);
      const r = preview * Math.PI / 180, end = [last[0] + 600 * Math.cos(r) / 111320, last[1] + 600 * Math.sin(r) / (111320 * Math.cos(last[0] * Math.PI / 180))];
      L.polyline([[last[0], last[1]], end], {interactive:false, color:"#dc2626", weight:2}).addTo(layer);
    }
    for(const [id, m] of all){
      const stale = now - m.t > 5 * 60000;
      const col = m.me ? "#1a73e8" : stale ? "#9ca3af" : colorFor(id);
      const pop = m.me ? () => '<b>Your saved location</b><br>This is where your party sees you.<br>Sent ' + ago(m.t) + '<br>' + m.lat.toFixed(5) + ', ' + m.lng.toFixed(5) + (st.dir != null ? '<br>Shooting toward ' + compassName(st.dir) + ' ' + Math.round(st.dir) + '° (' + Math.round(st.spread * 2) + '° wide)' : '') : () => infoHtml(m, false);
      if(m.dir != null) L.polygon(wedge(m.lat, m.lng, m.dir, 400, m.sp || 15), {interactive:false, color:"#ea580c", weight:1.5, fillColor:"#f97316", fillOpacity: stale && !m.me ? 0.12 : 0.3}).addTo(layer);
      if(m.noIcon) continue;
      L.marker([m.lat, m.lng], {zIndexOffset:400, icon:L.divIcon({className:"", iconSize:[32,58], iconAnchor:[16,55], popupAnchor:[0,-52],
        html:'<div class="pfig"><span class="pring" style="border-color:' + col + '"></span>' + avatarSvg(m.av, 56) + '</div>'})})
        .bindPopup(pop)
        .addTo(layer);
      L.marker([m.lat, m.lng], {interactive:false, keyboard:false, icon:L.divIcon({className:"", html:'<span class="mlabel' + (stale && !m.me ? ' stale' : '') + '">' + esc(m.n) + '</span>', iconSize:[0,0]})}).addTo(layer);
    }
    if(!sheet.hidden && sheet.dataset.mode === "party" && st.code) refreshLive();
  }
  // temperature and wind where you are (Environment Canada) and ground elevation (Natural Resources Canada CDEM);
  // refreshed every 15 minutes when there's signal
  let temp = null, tempAt = 0;
  async function refreshTemp(){
    if(!last || !navigator.onLine || Date.now() - tempAt < 15 * 60000) return;
    try{
      // only a rough area leaves the phone: weather for the 5 km square you're in (the same square for everyone
      // in it), and elevation for a point rounded to about 100 m
      const la = last[0], ln = last[1], c = 0.05, s0 = Math.floor(la / c) * c, w0 = Math.floor(ln / c) * c;
      const [w, el] = await Promise.all([
        Promise.all(["TT", "WSPD", "WD"].map(f => ecGrid(f, s0, w0, s0 + c, w0 + c, 1, 1))),
        fetch("https://geogratis.gc.ca/services/elevation/cdem/altitude?lat=" + la.toFixed(3) + "&lon=" + ln.toFixed(3), {referrerPolicy:"no-referrer", credentials:"omit"}).then(r => r.json()).catch(() => null)
      ]);
      const [tt, ws, wd] = w.map(a => a[0]);
      if(tt != null){ temp = {c:Math.round(tt * 10) / 10, w:ws != null ? ws * 3.6 : null, wd, el: el && typeof el.altitude === "number" ? el.altitude : null}; tempAt = Date.now(); }
    }catch(e){}
  }
  const ago = t => { const s = Math.round((Date.now() - t) / 1000); if(s < 60) return "just now"; if(s < 3600) return Math.round(s / 60) + " min ago";
    if(s < 86400) return Math.round(s / 3600) + " h ago"; const d = Math.round(s / 86400); return d === 1 ? "yesterday" : d + " days ago"; };
  // Listening: a WebSocket to the party's relay. It first replays what was sent while this phone was away
  // (12 hours at most), then passes each new message along. Reconnects by itself, backing off when it can't get through.
  // Some networks and blocker apps stop WebSockets; after two sockets in a row fail to open, the app checks the same
  // relay over plain HTTPS every 15 s instead, and tries a socket again every 5 minutes.
  let ws = null, wsTimer = null, wsPing = null, wsTries = 0, wsLastFrame = 0, relayUpAt = 0;
  let wsFails = 0, pollTimer = null, pollGen = -1, pollOkAt = 0, pollSince = 0;
  const seen = new Map();   // messages already handled (a reconnect replays a few seconds twice)
  function stopPoll(){ clearTimeout(pollTimer); pollTimer = null; pollGen = -1; pollOkAt = 0; }
  function stopListen(){
    clearTimeout(wsTimer); clearInterval(wsPing); wsTimer = wsPing = null;
    if(ws){ const s = ws; ws = null; try{ s.close(1000); }catch(e){} }
    relayUpAt = 0; stopPoll();
  }
  const pollingOk = () => pollGen === gen && pollOkAt && Date.now() - pollOkAt < 60000;
  function listen(){
    if(!st.code){ stopListen(); return; }
    // already connected to this party and hearing from the relay: keep it
    if(ws && ws.readyState === 1 && ws._topic === topic && Date.now() - wsLastFrame < 90000){ try{ ws.send("ping"); }catch(e){} return; }
    // on the slower HTTPS checks and they're working: check now rather than wait
    if(pollingOk()){ clearTimeout(pollTimer); poll(gen, key); return; }
    stopListen(); wsTries = 0;
    if(wsFails >= 2){ startPoll(gen, key); retry(gen, key); } else connect(gen, key);
  }
  function startPoll(g, k){
    if(pollGen === g && pollTimer) return;
    stopPoll(); pollGen = g;
    pollSince = lastHeard ? lastHeard - 5000 : 0;
    poll(g, k);
  }
  async function poll(g, k){
    pollTimer = null;
    if(g !== gen || pollGen !== g || !st.code) return;
    if(ws && ws.readyState === 1){ stopPoll(); return; }
    try{
      await storeReady;
      if(!STORE) throw new Error("setup");
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 15000);
      let r;
      try{ r = await fetch(STORE + "/live/" + topic + "?since=" + Math.max(0, pollSince), {headers: {"X-Party-Key": storeKey}, cache: "no-store", signal: ctl.signal}); }
      finally{ clearTimeout(tm); }
      if(!r.ok) throw new Error("status " + r.status);
      const j = await r.json();
      if(g !== gen || pollGen !== g) return;
      const first = !pollOkAt;
      pollOkAt = Date.now(); listenErrAt = 0;
      for(const x of (j.m || [])){
        if(typeof x.m === "string" && typeof x.t === "number"){ pollSince = Math.max(pollSince, x.t - 1); handle(x.m, x.t, g, k); }
      }
      if(first) refreshLive();
    }catch(e){
      if(g !== gen || pollGen !== g) return;
      pollOkAt = 0; if(!listenErrAt) listenErrAt = Date.now();
    }
    if(g === gen && pollGen === g) pollTimer = setTimeout(() => poll(g, k), document.visibilityState === "visible" ? 15000 : 60000);
  }
  async function connect(g, k){
    await storeReady;
    if(g !== gen || !st.code || !k) return;
    if(!STORE){ if(!listenErrAt) listenErrAt = Date.now(); return; }
    const since = lastHeard ? lastHeard - 5000 : 0;
    let s;
    try{ s = new WebSocket(STORE.replace(/^http/, "ws") + "/live/" + topic + "?since=" + since, ["nscl.v1", "k." + storeKey]); }
    catch(e){ return retry(g, k); }
    s._topic = topic; ws = s;
    s.onopen = () => {
      if(ws !== s) return;
      s._opened = true; wsTries = 0; wsFails = 0; stopPoll();
      listenErrAt = 0; relayUpAt = wsLastFrame = Date.now();
      clearInterval(wsPing);
      // a ping every 40 s keeps the line open (answered by Cloudflare itself, free); no answer for 2 minutes = reconnect
      wsPing = setInterval(() => { if(ws !== s) return; if(Date.now() - wsLastFrame > 120000){ try{ s.close(); }catch(e){} drop(s, g, k); return; } try{ s.send("ping"); }catch(e){} }, 40000);
      refreshLive();
    };
    s.onmessage = ev => {
      if(ws !== s) return;
      wsLastFrame = Date.now();
      if(ev.data === "pong") return;
      let f; try{ f = JSON.parse(ev.data); }catch(e){ return; }
      if(f.ready){ refreshLive(); return; }
      if(typeof f.m === "string" && typeof f.t === "number") handle(f.m, f.t, g, k);
    };
    s.onerror = s.onclose = () => drop(s, g, k);
  }
  function drop(s, g, k){
    if(ws !== s) return;
    ws = null; relayUpAt = 0; clearInterval(wsPing);
    if(!s._opened && ++wsFails >= 2 && g === gen) startPoll(g, k);
    if(!listenErrAt && !pollingOk()) listenErrAt = Date.now();
    refreshLive(); retry(g, k);
  }
  function retry(g, k){
    clearTimeout(wsTimer);
    if(g !== gen || !st.code) return;
    const wait = pollGen === g ? 300000 : [2, 5, 10, 30, 60][Math.min(wsTries++, 4)] * 1000;
    wsTimer = setTimeout(() => { if(g === gen) connect(g, k); }, navigator.onLine ? wait : 60000);
  }
  async function handle(sealed, time, g, k){
    if(seen.has(sealed)) return;
    seen.set(sealed, 1); if(seen.size > 1000) seen.delete(seen.keys().next().value);
    try{
      lastHeard = Math.max(lastHeard, time);
      lastRecv = Date.now();
      const m = await open(sealed, k);
      if(!m || g !== gen) return;
      if(m.g){ if(m.id !== st.id && gameHook) try{ gameHook(m); }catch(e){} return; }   // the side game (game.js)
      if(m.x){ if(m.id !== st.id && huntHook) try{ huntHook(m); }catch(e){} return; }   // check-in times (hunt.js)
      if(m.id === st.id && !m.snap) return;
      if(m.leave){ gone[m.id] = Math.max(gone[m.id] || 0, m.t || 0); delete members[m.id]; delete here[m.id]; saveMembers(); draw(); return; }
      if(m.here){ present(m); return; }
      if(m.mk){ if(mergeMarker(m.mk)){ savePm(); drawMarkers(); if(m.mk.meta) renameShown(); } return; }
      if(m.snap){ lastSnapSeen = Date.now(); let ch = false; for(const x of m.snap) ch = mergeMarker(x) || ch; if(ch){ savePm(); drawMarkers(); renameShown(); } return; }
      if(m.hello){
        present(m);
        // someone (re)joined: one phone answers with the full marker set, after a short random wait
        const asked = Date.now(); clearTimeout(snapTimer);
        snapTimer = setTimeout(() => { if(lastSnapSeen < asked) sendSnap(); }, 1500 + Math.random() * 4000);
        return;
      }
      if(typeof m.lat !== "number" || typeof m.lng !== "number") return;
      const prev = members[m.id];
      if(prev && prev.t > m.t) return;
      if(gone[m.id] && m.t <= gone[m.id]) return;   // sent before they cleared themselves, arrived after
      const num = v => typeof v === "number" && isFinite(v) ? v : null;
      members[m.id] = {n:String(m.n || "Someone").slice(0, 30), lat:m.lat, lng:m.lng, acc:num(m.acc), dir:num(m.dir), t:m.t,
        alt:num(m.alt), el:num(m.el), spd:num(m.spd), tc:num(m.tc), w:num(m.w), wd:num(m.wd), av: Number.isInteger(m.av) && m.av >= 0 && m.av < AVATARS.length ? m.av : 0,
        sp: typeof m.sp === "number" && m.sp >= 3 && m.sp <= 60 ? m.sp : 15};
      saveMembers(); draw();
    }catch(e){}
  }
  // someone said they're in the party (when joining, and every few minutes while they have no spot to send)
  function present(m){
    if(typeof m.id !== "string" || m.id === st.id || typeof m.t !== "number" || !m.n) return;
    if(gone[m.id] && m.t <= gone[m.id]) return;
    if(here[m.id] && here[m.id].t > m.t) return;
    here[m.id] = {n:String(m.n).slice(0, 30), t:m.t, why: ["off", "gps", "denied"].includes(m.why) ? m.why : "",
      av: Number.isInteger(m.av) && m.av >= 0 && m.av < AVATARS.length ? m.av : 0};
    saveMembers(); refreshLive();
  }
  // why you have no spot to send right now ("" when you do)
  const noSpotWhy = () => !st.share ? "off" : last ? "" : gpsDenied ? "denied" : "gps";
  let hereAt = 0;
  async function sayHere(force){
    const why = noSpotWhy();
    if(!st.code || !key || !st.name || !why || !navigator.onLine) return;
    if(Date.now() - hereAt < (force ? 20000 : 5 * 60000)) return;
    hereAt = Date.now();
    try{ await post({here:true, id:st.id, n:st.name, av:st.av, why, t:Date.now()}); }catch(e){ hereAt = 0; }
  }
  async function send(force){
    if(!st.code || !st.share || !last || !key){ if(force) sayHere(true); return; }
    const now = Date.now();
    const moved = lastSent ? distM(lastSent, last) : 1e9;
    if(!force && !pending && moved < 25 && now - lastSentAt < 3 * 60000) return;   // keeps well under the relay's free limits
    if(!navigator.onLine){ pending = true; sendErr = "offline"; return; }
    const cg = clearGen;
    try{
      await Promise.race([refreshTemp(), new Promise(r => setTimeout(r, 4000))]);   // don't hold your position for slow weather
      if(cg !== clearGen || !st.share) return;   // you cleared yourself while the weather loaded
      const f = lastFix || {};
      await publish(await seal({id:st.id, n:st.name || "Someone", av:st.av, sp:st.spread, lat:+last[0].toFixed(6), lng:+last[1].toFixed(6), dir:st.dir, t:now,
        acc: f.acc != null ? Math.round(f.acc) : null, alt: f.alt != null ? Math.round(f.alt) : null, spd: f.spd != null ? +f.spd.toFixed(1) : null,
        tc: temp ? temp.c : null, w: temp ? temp.w : null, wd: temp ? temp.wd : null, el: temp && temp.el != null ? Math.round(temp.el) : null}), 15000);
      if(cg !== clearGen){ post({id:st.id, leave:true, t:Date.now()}).catch(() => { st.leavePending = true; save(); }); return; }   // cleared mid-send: take it back
      lastSent = last.slice(); lastSentAt = now; pending = false; sendErr = "";
      st.saved = {lat:+last[0].toFixed(6), lng:+last[1].toFixed(6), t:now}; save(); draw();
    }catch(e){   // try again on the next minute tick, or as soon as there's signal
      pending = true;
      sendErr = !navigator.onLine ? "offline" : e.status === 429 ? "busy" : e.status ? String(e.status) : "unreachable";
      refreshLive();
    }
  }
  async function start(code, name){
    gen++; st.code = code; save(); loadPm(); remember(); if(name) rename(name); await setup(); listen(); send(true); draw(); drawMarkers();
    hereAt = Date.now();
    try{ await post({hello:true, id:st.id, n:st.name || "Someone", av:st.av, why:noSpotWhy(), t:Date.now()}); }catch(e){ hereAt = 0; }
    await storeSync(); remember();
    flush();
    clearInterval(sendTimer); sendTimer = setInterval(() => { send(false); sayHere(false); draw(); }, 60000);
  }
  async function leave(){
    if(st.code && key){ try{ await publish(await seal({id:st.id, leave:true, t:Date.now()})); }catch(e){} }
    gen++; stopListen(); clearInterval(sendTimer);
    st.code = ""; save(); for(const k in members) delete members[k]; for(const k in here) delete here[k]; lastHeard = 0; saveMembers(); pm = {}; outbox = []; draw(); drawMarkers();
  }
  async function switchTo(code){ if(code === st.code) return; if(st.code) await leave(); await start(code); }
  function renameShown(){ const t = !sheet.hidden && sheet.dataset.mode === "party" && sheet.querySelector(".pname"); if(t) t.textContent = partyName(); }
  // My parties: every party this phone has joined or saved, kept only on this phone.
  // One party is on at a time; the others wait here to be joined again.
  function addToList(code, label){
    const l = loadRecent();
    if(l.some(x => x.code === code)) return false;
    l.unshift({code, name:(label || "").trim().slice(0, 40) || "Party " + code.slice(0, 4), last:0}); saveRecent(l); return true;
  }
  // delete: off the list, and its saved markers and name off this phone (other members keep theirs)
  function deleteParty(code){
    if(!code || code === st.code) return;
    saveRecent(loadRecent().filter(x => x.code !== code));
    try{ localStorage.removeItem("partyMarkers:" + code); }catch(e){}
  }
  // a small clipboard button that copies just the party code
  const CLIP_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="3" width="8" height="4" rx="1"/><path d="M16 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/></svg>';
  const CHECK_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';
  const copyBtn = code => '<button class="cpy" data-copy="' + esc(code) + '" aria-label="Copy party code" title="Copy code">' + CLIP_SVG + '</button>';
  // the Clipboard API first; older iPhones and some home-screen apps refuse it, so fall back
  // to copying from a hidden text box, and if that fails too, leave the code selected to copy by hand
  async function copyText(t){
    try{ if(navigator.clipboard && window.isSecureContext){ await navigator.clipboard.writeText(t); return true; } }catch(e){}
    try{
      const ta = document.createElement("textarea");
      ta.value = t; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, t.length);
      const ok = document.execCommand("copy"); ta.remove(); if(ok) return true;
    }catch(e){}
    return false;
  }
  function wireCopy(){
    sheet.querySelectorAll("[data-copy]").forEach(b => b.onclick = async ev => {
      ev.stopPropagation();
      const ok = await copyText(b.dataset.copy);
      const tip = b.parentNode.querySelector(".cpytip") || b.insertAdjacentElement("afterend", Object.assign(document.createElement("span"), {className:"cpytip"}));
      tip.setAttribute("role", "status");
      if(ok){ b.innerHTML = CHECK_SVG; b.classList.add("done"); tip.textContent = "Copied"; }
      else {
        // show the whole code, selected, so a press and hold copies it
        let box = sheet.querySelector('.code[data-code="' + b.dataset.copy + '"]');
        if(box) tip.textContent = "Press and hold the code to copy it";
        else { tip.textContent = b.dataset.copy; tip.classList.add("sel"); box = tip; }
        const r = document.createRange(); r.selectNodeContents(box); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r);
      }
      clearTimeout(b._t);
      b._t = setTimeout(() => { if(b.isConnected){ b.innerHTML = CLIP_SVG; b.classList.remove("done"); tip.textContent = ""; tip.classList.remove("sel"); } }, ok ? 1800 : 5000);
    });
  }
  function recentHtml(){
    const l = loadRecent();
    if(st.code && !l.some(x => x.code === st.code)) l.unshift({code:st.code, name:partyName(), last:Date.now()});
    l.sort((a, b) => (b.code === st.code) - (a.code === st.code)); // the party you're in shows first
    const addRow = st.code ? '<div class="paddrow"><input type="text" id="pAddCode" placeholder="Paste a party code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button id="pAdd">Add</button></div>' +
      '<p class="note warn" id="pAddWarn" hidden></p>' : '';
    const help = '<details class="phelp"><summary>How My parties works</summary><p>' +
      (st.code ? 'Only one party is on at a time. Switching takes you off this party\'s map and stops sharing with it; its markers stay saved for when you come back. ' : '') +
      'Delete takes a party off this phone along with its saved markers. Others in the party keep theirs, and you can add it again with its code.</p></details>';
    if(!l.length) return st.code ? '<h3 class="psub">My parties</h3><div class="pcard">' + addRow + '</div>' : '';
    return '<h3 class="psub">My parties</h3><div class="pcard plistcard"><ul class="plist">' + l.map(x => x.code === st.code ?
      '<li class="cur"><span class="nm">' + esc(partyName()) + '<small><span class="pbadge">On now</span>' + esc(x.code.slice(0, 4)) + '…</small></span>' + copyBtn(x.code) + '</li>' :
      '<li><span class="nm">' + esc(x.name) + '<small>' + esc(x.code.slice(0, 4)) + '… · ' + (x.last ? 'last used ' + ago(x.last) : 'not joined yet') + '</small></span>' +
      copyBtn(x.code) + '<button data-sw="' + esc(x.code) + '">' + (st.code ? "Switch" : (x.last ? "Rejoin" : "Join")) + '</button>' +
      '<button class="danger" data-forget="' + esc(x.code) + '">Delete</button></li>').join("") + '</ul>' + addRow + '</div>' + help;
  }
  function wireRecent(){
    wireCopy();
    sheet.querySelectorAll("[data-sw]").forEach(b => b.onclick = () => {
      if(!needName()) return;
      b.disabled = true; b.textContent = st.code ? "Switching…" : "Joining…"; switchTo(b.dataset.sw).then(renderSheet);
    });
    sheet.querySelectorAll("[data-forget]").forEach(b => b.onclick = () => {
      if(!b.dataset.sure){ b.dataset.sure = 1; b.textContent = "Tap to delete"; setTimeout(() => { if(b.isConnected){ delete b.dataset.sure; b.textContent = "Delete"; } }, 4000); return; }
      deleteParty(b.dataset.forget); renderSheet();
    });
    const add = sheet.querySelector("#pAdd");
    if(add){
      const inp = sheet.querySelector("#pAddCode"), w = sheet.querySelector("#pAddWarn");
      let warned = "";
      inp.oninput = () => { w.hidden = true; warned = ""; };
      add.onclick = () => {
        const c = cleanCode(inp.value);
        if(c.length < 8) return;
        if(!appCode(c) && warned !== c){ warned = c; w.textContent = codeWarnText; w.hidden = false; return; }
        if(c === st.code || !addToList(c)){ w.textContent = "That party is already on your list."; w.hidden = false; return; }
        renderSheet();
      };
    }
  }
  // New parties get a random UUID (122 random bits), far beyond guessing.
  // Older parties keep their 16-letter code, so nobody has to re-join.
  function newCode(){
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  // tidy a typed or pasted code; a UUID pasted without dashes gets them back
  function cleanCode(v){
    let c = String(v || "").trim().toUpperCase().replace(/\s+/g, "");
    if(/^[0-9A-F]{32}$/.test(c)) c = c.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
    return c;
  }
  const codeWarnText = "This isn't a code the app made, so someone could guess it and see your party. Use a code from a new party instead, or tap again if your party really uses this code.";
  // codes this app has ever made: today's UUIDs and the older 16-letter ones
  const appCode = c => /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(c) ||
    /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(c);
  const joinLink = () => location.origin + location.pathname + "#join=" + st.code;

  const clock = t => { const d = new Date(t); return d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"); };
  // small status pills: green when recent, amber when old, grey when never
  function syncPill(label, t, never){
    const age = t ? Date.now() - t : 0, cls = !t ? "" : age < 15 * 60e3 ? "ok" : "old";
    return '<span' + (t ? ' title="' + clock(t) + '"' : '') + '><i class="' + cls + '"></i>' + label + ' <b>' + (t ? ago(t) : never) + '</b></span>';
  }
  function syncText(){
    const got = Math.max(lastRecv, lastHeard);
    const sent = lastSentAt ? syncPill("Sent", lastSentAt, "") : !st.share ? syncPill("Sent", 0, "sharing off")
      : !last ? syncPill("Sent", 0, "waiting for GPS") : syncPill("Sent", 0, pending ? "not yet" : "sending…");
    const relay = relayUpAt ? '<span title="Connected at ' + clock(relayUpAt) + '"><i class="ok"></i>Party relay <b>connected</b></span>'
      : pollingOk() ? '<span title="This network blocks the live link, so the app checks for news every 15 seconds"><i class="ok"></i>Party relay <b>checks every 15 s</b></span>'
      : listenErrAt && Date.now() - listenErrAt > 20000 ? '<span><i class="old"></i>Party relay <b>can\'t reach</b></span>'
      : '<span><i></i>Party relay <b>connecting…</b></span>';
    return relay + sent + syncPill("Heard from party", got, "nothing yet") +
      (STORE ? syncPill("Markers backed up", lastStoreSync, "not yet") : "");
  }
  // the warning under the sync pills: only "No signal" when the phone really is offline
  function relayNote(){
    if(!navigator.onLine || (pending && sendErr === "offline"))
      return '<p class="pnosig"><b>No signal.</b> Everyone stays where they were last seen. Your location sends as soon as you get service.</p>';
    if(pending && sendErr === "busy")
      return '<p class="pnosig"><b>The party relay is busy.</b> Too many updates came from this network in the last minute. Your spot goes out on the next try, about a minute from now.</p>';
    if((pending && sendErr) || (listenErrAt && Date.now() - listenErrAt > 20000))
      return '<p class="pnosig"><b>Can\'t reach the party relay.</b> Your phone is online, but the app\'s party server, which passes spots between phones, ' +
        (pending && sendErr && sendErr !== "unreachable" ? 'turned the update away (error ' + esc(sendErr) + ')' : 'isn\'t answering') +
        ', so the party can\'t see you or send you their spots. A blocker app, VPN or this network may be stopping it. The app keeps trying by itself.</p>';
    return '';
  }
  function meStatus(){
    if(!st.share) return "Sharing is off, so the party can't see where you are";
    if(pending && sendErr && sendErr !== "offline") return "Not reaching the party yet";
    if(lastSentAt) return "Party sees you · sent " + ago(lastSentAt);
    if(!last) return gpsDenied ? "Location is blocked on this phone, so the party only sees your name" : "Waiting for GPS before sending your spot";
    return pending ? "Will send when there's signal" : "Sending your spot…";
  }
  // the parts of the party panel that change by themselves (members, sync times, signal).
  // Only these get refreshed in the background, so typing, open sections and buttons you're
  // halfway through (like "Tap again to leave") are never wiped out.
  function liveHtml(){
    const list = Object.entries(members).sort((a, b) => b[1].t - a[1].t);
    const whyText = w => w === "off" ? "not sharing their location" : w === "denied" ? "location is blocked on their phone" : "waiting for their GPS";
    // a newer "no spot" note from someone who sent a spot earlier
    const nowNote = id => here[id] && here[id].t > members[id].t + 60000 && here[id].why ? ' · now ' + whyText(here[id].why) : '';
    const rows = list.map(([id, m]) =>
      '<li><span class="pav sm" style="box-shadow:inset 0 0 0 2px ' + colorFor(id) + '">' + avatarSvg(m.av || 0, 28) + '</span><span class="nm">' + esc(m.n) + '<small>Seen ' + ago(m.t) +
      (last ? ' · ' + fmtD(distM(last, [m.lat, m.lng])) + ' ' + compassName(bearing(last, [m.lat, m.lng])) : '') +
      (m.dir != null ? ' · shooting ' + compassName(m.dir) : '') + esc(nowNote(id)) + '</small></span><button data-show="' + esc(id) + '">Show</button></li>').join("") +
      // joined, but no spot on the map yet
      Object.entries(here).filter(([id]) => !members[id]).sort((a, b) => b[1].t - a[1].t).map(([id, m]) =>
      '<li class="nopos"><span class="pav sm" style="box-shadow:inset 0 0 0 2px ' + colorFor(id) + '">' + avatarSvg(m.av || 0, 28) + '</span><span class="nm">' + esc(m.n) +
      '<small>Joined ' + ago(m.t) + ' · not on the map: ' + esc(m.why ? whyText(m.why) : "no spot sent yet") + '</small></span></li>').join("");
    const count = list.length + Object.keys(here).filter(id => !members[id]).length;
    const me = '<li class="me' + (st.share && lastSentAt && !pending ? ' ok' : '') + '"><span class="pav sm">' + avatarSvg(st.av, 28) + '</span><span class="nm">' + esc(st.name || "Someone") +
      ' <span class="pbadge">You</span><small>' + esc(meStatus()) + '</small></span></li>';
    const n = count + 1;
    return '<h3 class="psub">In the party <span class="pcount">' + n + (n === 1 ? ' person' : ' people') + '</span></h3>' +
      '<div class="pcard pmembers"><ul class="mlist">' + me + rows + '</ul>' +
      (rows ? '' : '<p class="pempty">No one else has shown up yet. Others appear here as soon as they join, and on the map once their phone sends a spot. They stay listed for 12 hours after their last update.</p>') + '</div>' +
      '<h3 class="psub">Sync</h3><div class="psync">' + syncText() + '</div>' + relayNote();
  }
  function wireLive(){
    sheet.querySelectorAll("#pLive [data-show]").forEach(b => b.onclick = () => {
      const m = members[b.dataset.show]; if(!m) return;
      setFollow(false); map.setView([m.lat, m.lng], Math.max(map.getZoom(), 15)); sheet.hidden = true; sheet.dataset.mode = "";
    });
  }
  function refreshLive(){
    const box = sheet.querySelector("#pLive");
    if(box){ box.innerHTML = liveHtml(); wireLive(); }
  }
  const avSum = () => '<span class="pav">' + avatarSvg(st.av, 34) + '</span><span class="pavtxt">Map icon<b>' + esc(AVATARS[st.av].n) + '</b></span><span class="pmini">Change</span>';
  const pickerHtml = () => '<div class="avpick">' + AVATARS.map((a, i) =>
    '<button data-av="' + i + '"' + (i === st.av ? ' class="sel"' : '') + '>' + avatarSvg(i, 48) + esc(a.n) + '</button>').join("") + '</div>';
  function wirePicker(){
    sheet.querySelectorAll("[data-av]").forEach(b => b.onclick = () => {
      st.av = +b.dataset.av; save();
      sheet.querySelectorAll("[data-av]").forEach(x => x.classList.toggle("sel", x === b));
      sheet.querySelectorAll(".pavsum").forEach(x => x.innerHTML = avSum());
      sheet.querySelectorAll(".pmerow .pav").forEach(x => x.innerHTML = avatarSvg(st.av, 34));
      if(st.code) send(true);
    });
  }
  // a name is required to start, join or rejoin a party, so nobody shows up on the map as "Someone"
  function needName(){
    const n = sheet.querySelector("#pName"), v = (n ? n.value : st.name || "").trim();
    if(v){ st.name = v.slice(0, 30); save(); return true; }
    if(n){ n.classList.add("need"); n.placeholder = "Your name is needed to join"; n.focus(); n.scrollIntoView({block:"center"}); n.oninput = () => n.classList.remove("need"); }
    return false;
  }
  function renderSheet(){
    sheet.dataset.mode = "party";
    if(!st.code){
      sheet.innerHTML = '<h2>' + (Modes.hunt() ? "Hunting party" : "Party") + ' <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
        '<p class="pintro">See each other on the map and which way everyone is shooting (set yours with the aim button). Everyone joins with the same code. Positions are encrypted with it and need cell signal to send.</p>' +
        '<h3 class="psub">You</h3><div class="pcard">' +
        '<input type="text" id="pName" placeholder="Your name (e.g. Eli)" maxlength="30" value="' + esc(st.name) + '">' +
        '<details class="pavdet"><summary class="pavsum">' + avSum() + '</summary>' + pickerHtml() + '</details></div>' +
        '<h3 class="psub">Start or join</h3><div class="pcard">' +
        '<input type="text" id="pPartyName" placeholder="Party name (optional, e.g. Dad\'s camp)" maxlength="40">' +
        '<button class="primary pfull" id="pStart">Start a new party</button>' +
        '<div class="por"><span>or join one</span></div>' +
        '<input type="text" id="pCode" placeholder="Paste a party code" autocomplete="off" autocapitalize="characters" spellcheck="false">' +
        '<p class="note warn" id="pCodeWarn" hidden></p>' +
        '<div class="row"><button class="primary" id="pJoin">Join</button><button id="pAddOnly">Add to my parties</button></div></div>' + recentHtml();
      wirePicker(); wireRecent();
      sheet.querySelector("#pStart").onclick = () => { if(!needName()) return; start(newCode(), sheet.querySelector("#pPartyName").value).then(renderSheet); };
      const codeIn = sheet.querySelector("#pCode"), warn = sheet.querySelector("#pCodeWarn");
      let warned = "";
      codeIn.oninput = () => { warn.hidden = true; warned = ""; };
      const checked = () => {
        const c = cleanCode(codeIn.value);
        if(c.length < 8) return "";
        if(!appCode(c) && warned !== c){ warned = c; warn.textContent = codeWarnText; warn.hidden = false; return ""; }
        return c;
      };
      sheet.querySelector("#pJoin").onclick = () => {
        const c = checked(); if(!c) return;
        if(!needName()) return;
        start(c).then(renderSheet);
      };
      // save a party for later without joining it; the party name box above labels it
      sheet.querySelector("#pAddOnly").onclick = () => {
        const c = checked(); if(!c) return;
        if(!addToList(c, sheet.querySelector("#pPartyName").value)){ warn.textContent = "That party is already on your list."; warn.hidden = false; return; }
        renderSheet();
      };
    } else {
      sheet.innerHTML = '<h2><span class="pname">' + esc(partyName()) + '</span> <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
        '<div class="pcard">' +
        '<div class="pcardhead" id="pRenRow"><span class="plabel">Party code</span><button class="pmini" id="pRen">Rename party</button></div>' +
        '<div class="codewrap"><div class="code' + (st.code.length > 20 ? ' long' : '') + '" data-code="' + esc(st.code) + '">' + esc(st.code) + '</div>' + copyBtn(st.code) + '</div>' +
        '<button class="primary pfull" id="pCopy">Copy invite link</button>' +
        '<p class="phint">Anyone with this code can see everyone\'s location, so only share it with people you trust. If it gets out, start a new party.</p></div>' +
        '<h3 class="psub">You</h3><div class="pcard">' +
        (st.name ? '' : '<div class="paddrow" id="pNameRow"><input type="text" id="pName" class="need" placeholder="Your name, so the party knows who you are" maxlength="30"><button class="primary" id="pNameSave">Save</button></div>') +
        '<div class="pmerow"><span class="pav">' + avatarSvg(st.av, 34) + '</span><span class="pmeinfo"><b>' + esc(st.name || "Someone") + '</b><small id="pShareTxt">' + (st.share ? "Sharing your location" : "Not sharing your location") + '</small></span>' +
        '<label class="tog" title="Share my location"><input type="checkbox" id="pShare" aria-label="Share my location as ' + esc(st.name || "Someone") + '"' + (st.share ? ' checked' : '') + '><span></span></label></div>' +
        '<div class="pmeacts">' + (st.name ? '<button class="pmini" id="pRename">Change my name</button>' : '') +
        '</div><details class="pavdet"><summary class="pavsum">' + avSum() + '</summary>' + pickerHtml() + '</details></div>' +
        '<div id="pLive">' + liveHtml() + '</div>' +
        '<p class="psafety"><b>Safety aid only.</b> Always identify your target and what\'s beyond it. Positions can be minutes old, or missing where there\'s no signal or when the app isn\'t open on screen. Shooting arcs are drawn 400 m long; a bullet goes much farther.</p>' +
        recentHtml() +
        '<button id="pLeave" class="pleave">Leave party</button>';
      wireLive(); wireRecent();
      const nameSave = sheet.querySelector("#pNameSave");
      if(nameSave) nameSave.onclick = () => { if(needName()){ send(true); renderSheet(); } };
      const rn = sheet.querySelector("#pRename");
      if(rn) rn.onclick = () => { const v = prompt("Your name in the party:", st.name); if(v && v.trim()){ st.name = v.trim().slice(0, 30); save(); send(true); renderSheet(); } };
      sheet.querySelector("#pRen").onclick = () => {
        const row = sheet.querySelector("#pRenRow");
        row.innerHTML = '<input type="text" id="pRenIn" maxlength="40" value="' + esc(partyName()) + '" style="flex:1;margin:0"><button class="primary" id="pRenSave">Save</button>';
        const i = row.querySelector("#pRenIn"); i.focus(); i.select();
        const go = () => { if(i.value.trim()) rename(i.value); renderSheet(); };
        row.querySelector("#pRenSave").onclick = go; i.onkeydown = e => { if(e.key === "Enter") go(); };
      };
      sheet.querySelector("#pCopy").onclick = async ev => {
        ev.target.textContent = (await copyText(joinLink())) ? "Link copied" : joinLink();
      };
      sheet.querySelector("#pLeave").onclick = ev => {
        if(ev.target.dataset.sure) leave().then(renderSheet);
        else { ev.target.dataset.sure = 1; ev.target.textContent = "Tap again to leave"; }
      };
      sheet.querySelector("#pShare").onchange = ev => { st.share = ev.target.checked; save(); if(st.share) send(true); draw();
        const t = sheet.querySelector("#pShareTxt"); if(t) t.textContent = st.share ? "Sharing your location" : "Not sharing your location"; };
      wirePicker();
    }
    const c = sheet.querySelector("#shClose"); if(c) c.onclick = () => { sheet.hidden = true; sheet.dataset.mode = ""; };
  }
  // joining from an invite link (the code stays after the # so it never reaches a server)
  const m = /#join=([A-Z0-9-]{8,})/i.exec(location.hash);
  if(m){ history.replaceState(null, "", location.pathname); if(cleanCode(m[1]) !== st.code){ st.code = ""; setTimeout(() => { sheet.hidden = false; renderSheet(); const i = sheet.querySelector("#pCode"); if(i) i.value = cleanCode(m[1]); }, 600); } }
  if(st.code) start(st.code);
  setInterval(() => { if(!sheet.hidden && sheet.dataset.mode === "party" && st.code) refreshLive(); }, 30000);
  document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible" && st.code){ listen(); send(true); storeSync(); } });
  addEventListener("online", async () => {
    if(!st.code) return;
    if(st.leavePending){ try{ await post({id:st.id, leave:true, t:Date.now()}); st.leavePending = false; save(); }catch(e){} }
    listen(); send(true); flush(); storeSync();
  });
  return {
    inParty: () => !!st.code,
    isShown: () => !!(st.share && st.saved),
    postNow(){ if(st.code){ st.share = true; st.leavePending = false; save(); return send(true).then(() => pending); } return Promise.resolve(null); },
    sharedMarkers: () => st.code ? Object.values(pm).filter(x => !x.del && !x.meta).map(x => Object.assign({shared:true}, x)) : [],
    addMarker(m){ const x = Object.assign({}, m, {by: st.name || "Someone", t: Date.now()}); mergeMarker(x); outbox.push(pm[x.id]); savePm(); flush(); },
    delMarker(id){ const x = {id, del:true, t: Date.now()}; mergeMarker(x); outbox.push(x); savePm(); flush(); },
    getDir: () => st.dir,
    setDir(d){ st.dir = d; preview = null; save(); send(true); draw(); },
    setDirLocal(d){ st.dir = d; save(); draw(); },
    // take yourself off the map: no direction, no saved location, stop sharing, and tell the party
    async clearMe(){
      clearGen++; pending = false;
      st.dir = null; st.saved = null; st.share = false; preview = null; save(); draw();
      if(st.code && key){ try{ await post({id:st.id, leave:true, t:Date.now()}); st.leavePending = false; save(); return true; }catch(e){ st.leavePending = true; save(); return false; } }
      return null;
    },
    preview(d, sp, locked){ preview = d; if(sp) previewSpread = sp; previewLocked = !!locked; draw(); },
    getSpread: () => st.spread || 15,
    setSpread(sp){ st.spread = sp; save(); },
    // the side game talks over the same encrypted party channel
    game: {
      send(o){ return post(Object.assign({}, o, {id:st.id, n:st.name || "Someone", t:Date.now()})); },
      me: () => ({id:st.id, n:st.name || "", code:st.code}),
      hook(fn){ gameHook = fn; }
    },
    // check-in ("back by") messages from hunt.js, over the same encrypted party channel; no position at the top
    // level, so older versions of the app don't mistake one for a location
    hunt: {
      send(o){ return post(Object.assign({}, o, {id:st.id, n:st.name || "Someone", t:Date.now()})); },
      me: () => ({id:st.id, n:st.name || "", code:st.code}),
      hook(fn){ huntHook = fn; }
    },
    open(){ if(typeof setPanel === "function") setPanel(""); sheet.hidden = false; renderSheet(); }, tick(){ send(false); draw(); }, myInfo};
})();
function shareTick(){ party.tick(); }
document.getElementById("party").onclick = () => party.open();

// ---------- Shooting direction: aim, Set it, then Save your location (with it, or without) ----------
let aimDraft = 0, aimMode = "slide", aimTimer = null, aimWasFollowing = false;
const aimCard = document.getElementById("aimCard"), aimBtn = document.getElementById("aimBtn");
const aimRange = document.getElementById("aimRange"), aimVal = document.getElementById("aimVal"), aimNote = document.getElementById("aimNote");
const aimWidth = document.getElementById("aimWidth"), aimWidthVal = document.getElementById("aimWidthVal");
const aimSave = document.getElementById("aimSave"), aimSet = document.getElementById("aimSet"), aimClear = document.getElementById("aimClear");
function aimRender(){
  const set = party.getDir();
  const matches = set != null && Math.round(set) === Math.round(aimDraft) && party.getSpread() === +aimWidth.value;
  aimVal.textContent = compassName(aimDraft) + " " + Math.round(aimDraft) + "°";
  aimWidthVal.textContent = (+aimWidth.value * 2) + "°";
  aimSet.textContent = matches ? "Direction set ✓" : set != null ? "Update direction" : "Set direction";
  aimSet.classList.toggle("done", matches);
  aimClear.disabled = set == null && !(party.inParty() && party.isShown());
  aimSave.textContent = set != null ? "Save location + direction (" + compassName(set) + ")" : "Save location (no direction)";
  party.preview(aimDraft, +aimWidth.value, matches);   // solid once set, dashed while you're still adjusting
}
function aimShow(d){ aimDraft = d; aimRender(); }
aimWidth.addEventListener("input", aimRender);
function aimSetMode(m){
  aimMode = m;
  document.getElementById("aimPhone").classList.toggle("on", m === "phone");
  document.getElementById("aimSlide").classList.toggle("on", m === "slide");
  aimRange.disabled = m === "phone";
  clearInterval(aimTimer);
  if(m === "phone"){
    startCompass();
    aimNote.textContent = "Hold the phone flat and point its top where you'll shoot, then tap Set direction.";
    aimTimer = setInterval(() => {
      const h = compass != null ? compass : gpsCourse;
      if(h == null){ aimNote.textContent = "No compass reading yet. If nothing shows, use the slider."; return; }
      aimRange.value = Math.round(h); aimShow(Math.round(h));
    }, 150);
  } else {
    aimNote.textContent = "Drag to aim, then tap Set direction. The dashed wedge shows it live.";
  }
}
function openAim(){
  if(typeof setPanel === "function") setPanel("");
  document.getElementById("sheet").hidden = true;
  if(!last){ setStatus(false, "Waiting for your location", "Your shooting direction starts from where you are. Tap the locate button first."); }
  const cur = party.getDir();
  aimDraft = cur == null ? 0 : Math.round(cur);
  aimRange.value = aimDraft;
  aimWidth.value = party.getSpread();
  aimCard.hidden = false;
  aimWasFollowing = following;
  if(last){ setFollow(false); map.setView(last, Math.max(map.getZoom(), 15), {animate:false}); map.panBy([0, Math.round(aimCard.offsetHeight / 2 + 30)], {animate:false}); }
  aimSetMode("slide");
  aimRender();
}
function closeAim(){
  clearInterval(aimTimer); aimCard.hidden = true; party.preview(null);
  if(aimWasFollowing && last){ setFollow(true); map.setView(last, map.getZoom()); }
}
function showAimBtn(){
  const d = party.getDir();
  aimBtn.classList.toggle("set", d != null);
  document.getElementById("aimTxt").textContent = d == null ? "" : compassName(d);
  aimBtn.setAttribute("aria-label", d == null ? "Shooting direction" : "Shooting direction " + compassName(d) + ", tap to change");
  aimBtn.querySelector("svg").style.transform = "rotate(" + (d == null ? 0 : d) + "deg)";   // the beam is drawn pointing north
}
aimRange.addEventListener("input", () => aimShow(+aimRange.value));
document.getElementById("aimPhone").onclick = () => aimSetMode("phone");
document.getElementById("aimSlide").onclick = () => aimSetMode("slide");
aimSet.onclick = () => {
  // lock it: stop following the phone's compass so the wedge stays put
  if(aimMode === "phone"){ clearInterval(aimTimer); aimSetMode("slide"); }
  aimRange.value = Math.round(aimDraft);
  party.setSpread(+aimWidth.value); party.setDirLocal(Math.round(aimDraft)); aimDraft = Math.round(aimDraft);
  showAimBtn(); aimRender();
  aimNote.textContent = "Direction set. Save to share it, or move the slider to change it.";
};
aimClear.onclick = async () => {
  closeAim();                          // stops the compass preview first, so nothing redraws the wedge
  const p = party.clearMe(); showAimBtn();
  const sent = await p;
  if(sent === null) setStatus("ok", "Cleared", "Your shooting direction is removed from the map.");
  else setStatus("ok", "Removed from the map", sent
    ? "Your icon and shooting direction are gone for you and your party. Save your location again to reappear."
    : "Your icon and shooting direction are gone. Your party will see the change when you get signal. Save your location again to reappear.");
};
document.getElementById("aimCancel").onclick = closeAim;
aimSave.onclick = async () => {
  const d = party.getDir();
  closeAim(); showAimBtn();
  const what = d != null ? "shooting " + compassName(d) + " (" + Math.round(party.getSpread() * 2) + "° wide)" : "with no shooting direction";
  if(!party.inParty()){ setStatus("ok", "Saved on your map", "Saved " + what + ". Join a party (Party tab) to share it."); return; }
  const pend = await party.postNow();
  setStatus("ok", pend ? "Location saved" : "Location sent to your party", pend ? "No signal right now: it sends as soon as you get service." : "Your party sees you here, " + what + ".");
};
aimBtn.onclick = () => aimCard.hidden ? openAim() : closeAim();
showAimBtn();

// ---------- "Add to home screen" banner (hidden once installed) ----------
{
  const box = document.getElementById("install"), txt = document.getElementById("installText"), go = document.getElementById("installGo");
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  // closing the banner only snoozes it for 3 days: deleting the home-screen icon doesn't clear Safari's memory of it,
  // so a "forever" would hide it for good on a phone that removed the app. Also always reachable from Layers.
  let dismissed = false, prompted = null;
  try{ dismissed = Date.now() - (+localStorage.getItem("installSnooze") || 0) < 3 * 86400000; localStorage.removeItem("installDismissed"); }catch(e){}
  const hide = (snooze) => { box.hidden = true; if(snooze){ try{ localStorage.setItem("installSnooze", String(Date.now())); }catch(e){} } };
  const iosSteps = () => { txt.innerHTML = "<b>Two taps</b>Tap Share in the toolbar, then “Add to Home Screen”."; go.hidden = true; };
  const showBanner = () => { txt.innerHTML = "<b>Sunstone app</b>Add it to your home screen"; go.hidden = false; box.hidden = false;
    go.onclick = prompted ? async () => { prompted.prompt(); const r = await prompted.userChoice.catch(() => null); if(r && r.outcome === "accepted") hide(false); } : iosSteps; };
  const addLink = document.getElementById("addHome");
  if(standalone()){ if(addLink) addLink.hidden = true; }
  else {
    if(addLink) addLink.onclick = () => { if(typeof setPanel === "function") setPanel(""); showBanner(); if(isIOS && !prompted) iosSteps(); };
    if(isIOS && !dismissed) showBanner();
    addEventListener("beforeinstallprompt", e => { e.preventDefault(); prompted = e; if(!dismissed) showBanner(); });
  }
  addEventListener("appinstalled", () => hide(false));
  matchMedia("(display-mode: standalone)").addEventListener?.("change", ev => { if(ev.matches) hide(false); });
  document.getElementById("installX").onclick = () => hide(true);
}

// ---------- The app's new home: carry markers, party and settings across (all inside the link, never sent to a server) ----------
{
const NEW_HOME = "https://ns-crown-land.nscl-f057734a.workers.dev/";
const OLD_HOST = /\.github\.io$/.test(location.hostname);
const MOVE_KEYS = ["markers", "target", "party", "partyRecent", "layers", "base", "deerHi", "deerRun", "deerName", "deerPlan", "modes", "layersSet"];
const enc = str => { let b = ""; for(const x of new TextEncoder().encode(str)) b += String.fromCharCode(x); return btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const dec = t => { const b = atob(t.replace(/-/g, "+").replace(/_/g, "/")); return new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0))); };
function exportCode(){
  const d = {};
  for(const k of MOVE_KEYS){ try{ const v = localStorage.getItem(k); if(v != null) d[k] = v; }catch(e){} }
  return "NSCL1." + enc(JSON.stringify(d));
}
// shows exactly what would be brought in and asks first, so a link from someone else can't quietly put you in their party
function importCode(code){
  code = String(code || "").trim().replace(/^.*#import=/, "");
  if(!code.startsWith("NSCL1.")) return alert("That doesn't look like a transfer code from the old app.");
  let d;
  try{ d = JSON.parse(dec(code.slice(6))); }catch(e){ return alert("That transfer code is damaged. Copy it again from the old app."); }
  const clean = {};
  for(const k of MOVE_KEYS) if(typeof d[k] === "string" && d[k].length < 400000) clean[k] = d[k];
  const lines = [];
  try{ const m = JSON.parse(clean.markers || "[]"); if(m.length) lines.push("• " + m.length + " of your markers"); }catch(e){}
  try{ const pa = JSON.parse(clean.party || "{}"); if(pa.name) lines.push("• Your name: " + pa.name);
    if(pa.code){ const rec = JSON.parse(clean.partyRecent || "[]").find(x => x.code === pa.code); lines.push("• Hunting party: " + (rec ? rec.name : "Party") + " (code " + pa.code.slice(0, 4) + "…)"); } }catch(e){}
  try{ const r = JSON.parse(clean.partyRecent || "[]"); if(r.length > 1) lines.push("• " + r.length + " recent parties"); }catch(e){}
  if(clean.deerHi) lines.push("• Oh Deer! trophy wall");
  if(clean.layers || clean.base) lines.push("• Map and layer settings");
  if(!lines.length) return alert("There was nothing to bring over in that code.");
  if(!confirm("Bring this over from the old app?\n\n" + lines.join("\n") + "\n\nThis replaces what's on this copy of the app." + (clean.party && /"code":"[^"]/.test(clean.party) ? "\n\nIt joins a hunting party: everyone in that party will see where you are. Only continue if you copied this from your own old app." : "") + "\n\nShared party markers come back from the party when you're online. Save the offline map again from the Offline tab.")) return;
  for(const k in clean){ try{ localStorage.setItem(k, clean[k]); }catch(e){} }
  try{ if(!clean.modes) localStorage.setItem("modes", JSON.stringify(["hunt"])); if(!clean.layersSet) localStorage.removeItem("layersSet"); }catch(e){}
  history.replaceState(null, "", location.pathname);
  location.reload();
}
const hashImport = /#import=([A-Za-z0-9._-]+)/.exec(location.hash);
if(hashImport){ history.replaceState(null, "", location.pathname); if(!OLD_HOST) setTimeout(() => importCode(hashImport[1]), 800); }   // out of the address bar and history right away

const mv = document.getElementById("moveData");
if(OLD_HOST){
  mv.textContent = "Move to the app's new address";
  const go = async () => {
    const code = exportCode();
    try{ await navigator.clipboard.writeText(code); }catch(e){}
    location.href = NEW_HOME + "#import=" + code;
  };
  mv.onclick = go;
  // a one-time card pointing to the new home
  let seen = false; try{ seen = localStorage.getItem("movedNotice") === "1"; }catch(e){}
  if(!seen){
    const card = document.createElement("div");
    card.className = "install"; card.style.top = "calc(env(safe-area-inset-top,0px) + 112px)"; card.style.bottom = "auto"; card.style.right = "10px";
    const inst = document.getElementById("install"); if(inst) inst.remove();   // don't offer to install the old address
    card.innerHTML = '<img src="icon-192.png" alt=""><span><b>The app has a new home</b>Tap Move: your markers, party and scores come with you.</span><button class="go">Move</button><button class="xbtn" aria-label="Close">×</button>';
    card.querySelector(".go").onclick = go;
    card.querySelector(".xbtn").onclick = () => { card.remove(); try{ localStorage.setItem("movedNotice", "1"); }catch(e){} };
    document.body.appendChild(card);
  }
} else {
  mv.onclick = () => { const c = prompt("Paste the transfer code from the old app (it was copied when you tapped Move there):"); if(c) importCode(c); };
}
}

if("serviceWorker" in navigator){
  // pick up new versions right away: check on open, reload once when a new version takes over
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  const busy = () => !document.getElementById("sheet").hidden || !document.getElementById("layers").hidden || !document.getElementById("aimCard").hidden || !!document.querySelector(".gm:not([hidden])");
  const reloadWhenIdle = () => { if(reloaded) return; if(document.visibilityState === "hidden" || !busy()){ reloaded = true; location.reload(); } else setTimeout(reloadWhenIdle, 2000); };
  navigator.serviceWorker.addEventListener("controllerchange", () => { if(hadController) reloadWhenIdle(); });
  navigator.serviceWorker.register("sw.js", {updateViaCache:"none"}).then(reg => {
    reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") reg.update().catch(() => {}); });
  }).catch(() => {});
  // satellite tiles: ask the service worker to refresh the ones that are 12+ hours old (it skips if it ran in the last 10 minutes)
  if(ESRI_KEY){
    const sweep = () => { const sw = navigator.serviceWorker.controller; if(sw && navigator.onLine !== false) sw.postMessage({type:"esri-sweep"}); };
    setTimeout(sweep, 20000);
    setInterval(sweep, 30 * 60e3);
    addEventListener("online", sweep);
    document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") sweep(); });
  }
}

// ---- Warnings (on screen only: no sound or vibration, so nothing spooks deer) ----
// Each warning shows when it starts. Closing it hides it until the situation ends and happens again.
const alertBox = document.getElementById("alerts"), alertsOn = {}, alertsHidden = new Set();
function setAlert(key, title, sub){
  if(alertsHidden.has(key)) return;
  let el = alertsOn[key];
  if(!el){
    el = alertsOn[key] = document.createElement("div"); el.className = "alert" + (key.startsWith("arc:") ? " arc" : "");
    const x = document.createElement("button"); x.className = "ax"; x.setAttribute("aria-label", "Dismiss"); x.textContent = "×";
    x.onclick = () => { alertsHidden.add(key); el.remove(); delete alertsOn[key]; };
    el.append(document.createElement("b"), document.createElement("small"), x);
    alertBox.append(el);
  }
  el.querySelector("b").textContent = title; el.querySelector("small").textContent = sub;
}
function clearAlerts(prefix, keep){
  for(const k of Object.keys(alertsOn)) if(k.startsWith(prefix) && !keep.has(k)){ alertsOn[k].remove(); delete alertsOn[k]; }
  for(const k of [...alertsHidden]) if(k.startsWith(prefix) && !keep.has(k)) alertsHidden.delete(k);
}

// Rules that come with being inside a particular area (where you are, not general rules)
function areaRules(lat, lng){
  const out = [];
  if(!Modes.hunt()) return out;
  for(const a of protectedAt(lat, lng)){
    const n = a.n, k = "area:" + a.t + ":" + n;
    if(a.t === "Provincial park") out.push([k, "Inside " + n, "Hunting is prohibited or restricted in provincial parks."]);
    else if(a.t === "National park") out.push([k, "Inside " + n, "No hunting in national parks. Federal firearm rules apply."]);
    else if(a.t === "Nature reserve") out.push([k, "Inside " + n, "Hunting is prohibited or restricted in nature reserves."]);
    else if(a.t === "National wildlife area") out.push([k, "Inside " + n, "Hunting and trapping gear isn't allowed in national wildlife areas."]);
    else if(a.t === "Migratory bird sanctuary") out.push([k, "Inside " + n, "No migratory bird hunting here."]);
    else if(a.t === "Game sanctuary") out.push([k, a.sp === "liscomb" ? "Inside the Liscomb Game Sanctuary" : a.sp === "chignecto" ? "Inside the Chignecto Game Sanctuary" : "Inside a game sanctuary",
      a.sp === "liscomb" ? "Only a one-week hunt from the third Monday in October: muzzleloader, bow or crossbow." :
      a.sp === "chignecto" ? "Bows only, during deer season." : "Hunting is prohibited in game sanctuaries."]);
    else if(n === "Tobeatic Wildlife Management Area") out.push([k, "Inside the Tobeatic Wildlife Management Area", "Only a one-week hunt from the third Monday in October: muzzleloader, bow or crossbow, no motors. No deer baiting."]);
  }
  return out.concat(regionRules(lat, lng));
}
let areaAt = null;
function areaAlerts(ll){
  if(!protAreas.length && !Object.keys(provData).length) return;
  if(areaAt && distM(areaAt, ll) < 15) return;   // only re-check after you've moved a bit
  areaAt = ll.slice();
  const keys = new Set();
  for(const [k, t, s] of areaRules(ll[0], ll[1])){ keys.add(k); setAlert(k, t, s); }
  clearAlerts("area:", keys);
}

// Bait pile rules that depend on where the pile is
function baitNote(el, m){
  if(!el) return;
  const msgs = [];
  if(m.icon === "🌽"){
    const pa = protectedAt(m.lat, m.lng);
    if(pa.some(a => a.t === "Wilderness area")) msgs.push("Bear baiting isn't allowed in wilderness areas.");
    if(pa.some(a => /Tobeatic/.test(a.n))) msgs.push("Deer baiting isn't allowed in the Tobeatic.");
  }
  el.textContent = msgs.join(" "); el.hidden = !msgs.length;
}

// Sunset / sunrise countdown, worked out on the phone (no signal needed)
function sunTimes(ms, lat, lng){
  const rad = Math.PI / 180, J1970 = 2440588, J2000 = 2451545, J0 = 0.0009, e = rad * 23.4397;
  const d = ms / 864e5 - 0.5 + J1970 - J2000, lw = rad * -lng, phi = rad * lat;
  const n = Math.round(d - J0 - lw / (2 * Math.PI));
  const ds = J0 + lw / (2 * Math.PI) + n;
  const M = rad * (357.5291 + 0.98560028 * ds);
  const L = M + rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + rad * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const transit = a => J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const noon = transit(ds);
  const cosw = (Math.sin(-0.833 * rad) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if(cosw < -1 || cosw > 1) return null;
  const set = transit(J0 + (Math.acos(cosw) + lw) / (2 * Math.PI) + n), rise = noon - (set - noon);
  const toMs = j => (j + 0.5 - J1970) * 864e5;
  return {rise: toMs(rise), set: toMs(set)};
}
const sunChip = document.getElementById("sunChip");
function sunTick(){
  const c = last || (() => { const m = map.getCenter(); return [m.lat, m.lng]; })();
  // in Nova Scotia the chip counts down legal shooting hours instead (hunt.js)
  if(typeof legalChip === "function" && legalChip(c)) return;
  const now = Date.now(), t = sunTimes(now, c[0], c[1]);
  if(!t){ sunChip.hidden = true; return; }
  const span = ms => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + "m"; };
  let txt;
  if(now < t.rise) txt = "Sunrise in " + span(t.rise - now);
  else if(now < t.set) txt = "Sunset in " + span(t.set - now);
  else { const t2 = sunTimes(now + 864e5, c[0], c[1]); txt = t2 ? "Sunrise in " + span(t2.rise - now) : ""; }
  sunChip.textContent = "☀ " + txt; sunChip.hidden = !txt;
}
sunTick(); setInterval(sunTick, 30000);

// ---------- My activities: asked once on a new phone, changed any time under Layers ----------
const modeBoxes = sel => Modes.ALL.map(m => '<label class="modepick"><input type="checkbox" value="' + m.k + '"' + (sel.includes(m.k) ? " checked" : "") +
  '><span><b>' + m.n + '</b><small>' + m.d + '</small></span></label>').join("");
const ticked = el => [...el.querySelectorAll(".modepick input:checked")].map(i => i.value);
function applyModes(){
  modeDefaults();
  for(const k of ["deer", "scent", "water", "gdist", "gocc", "gtail"]){
    const cb = document.querySelector('#layers input[data-k="' + k + '"]'); if(cb) cb.checked = !!layerOn[k];
    applyLayer(k);
  }
  applyCanoe();
  document.getElementById("modesTxt").textContent = Modes.ALL.filter(m => Modes.has(m.k)).map(m => m.n).join(", ");
  document.getElementById("legParty").textContent = Modes.hunt() ? "Hunting party" : "Party";
  // no shooting direction stays shared once Hunting is off (other people's still show, for safety)
  if(!Modes.hunt()){
    if(!aimCard.hidden) closeAim();
    if(party.getDir() != null) party.setDir(null);
    showAimBtn(); clearAlerts("area:", new Set());
  }
  areaAt = null; if(last) areaAlerts(last);
  if(statusPoint) check(statusPoint[0], statusPoint[1], statusWho);
  sunChip.classList.remove("warnchip"); sunTick();
  if(window.NSHunt && NSHunt.onModes) NSHunt.onModes();
}
function openModes(){
  setPanel("");
  draft = null; sheet.dataset.mode = "modes"; sheet.hidden = false;
  sheet.innerHTML = '<h2>My activities <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
    '<p class="note">Tick all that you do. Each one switches on its own map layers, tools and gear.</p>' + modeBoxes(Modes.list()) +
    '<p class="warnnote" id="modeWarn" hidden>Keep at least one ticked.</p>';
  sheet.querySelector("#shClose").onclick = closeSheet;
  sheet.querySelectorAll(".modepick input").forEach(cb => cb.onchange = () => {
    const warn = sheet.querySelector("#modeWarn");
    if(!Modes.set(ticked(sheet))){ cb.checked = true; warn.hidden = false; return; }
    warn.hidden = true; applyModes();
  });
}
function askModes(then){
  const d = document.createElement("div");
  d.className = "nsprd modesask"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "modesTitle");
  d.innerHTML = '<div class="nsprdcard"><b id="modesTitle">What do you do out here?</b><p>Tick all that apply. You can change this later under Layers.</p>' +
    modeBoxes(Modes.preset) + '<div class="nsprdbtns"><button class="linkbtn haveCode">I have a backup code</button><button class="go">Continue</button></div></div>';
  d.querySelector(".haveCode").onclick = async () => {
    const c = prompt("Type or paste your backup code (it starts with SUN):");
    if(!c || !window.SunBackup) return;
    const problem = await SunBackup.restore(c);
    if(problem) alert(problem);
  };
  const go = d.querySelector(".go"), sync = () => { go.disabled = !ticked(d).length; };
  d.querySelectorAll(".modepick input").forEach(cb => cb.onchange = sync);
  go.onclick = () => { if(!Modes.set(ticked(d))) return; d.remove(); applyModes(); if(then) then(); };
  sync(); document.body.appendChild(d);
}
document.getElementById("modesBtn").onclick = openModes;
applyModes();

// ---------- First open: a short tour (skippable at any step), then the disclaimer. Neither shows again. ----------
{
const TOUR = [
  {el:"status", t:"Crown land check", d:"This tells you if the spot you're standing on is crown land, private, a park or a reserve. Tap anywhere on the map to check another spot."},
  {el:"follow", t:"Find me", d:"Live GPS. Tap it to put the map back on you and keep it following you as you walk."},
  {el:"layBtn", t:"Layers", d:() => "Switch between Street, Satellite and Topo, and turn on property lines, " + (Modes.hunt() ? "deer zones, " : "") + "wind and gold spots. My activities, the legend and data sources are in here too."},
  {el:"mk", t:"Markers", d:() => "Press and hold the map to drop a marker, like " + (Modes.hunt() ? "your stand or the truck" : "your camp or the car") + ". Pick one here and an arrow points you back to it."},
  {el:"party", t:() => Modes.hunt() ? "Hunting party" : "Party", d:"Share where you are with your party using a party code. Everything is encrypted on your phone before it's sent."},
  {el:"aimBtn", t:"Shooting direction", d:"Set the direction you're shooting so your party sees your lane on the map. You get a warning if someone is in it, or if you walk into theirs."},
  {el:"toolsBtn", t:"Tools", d:() => Modes.hunt() ? "Under Hunting: today's legal shooting hours and open seasons, and the Oh Deer! game. Below that, the other tools and the gear shop." : "Weather, tracks, measuring, the gear shop and more."},
  {el:"dl", t:"Offline", d:"Download your area before you head out, so the map still works with no cell signal."}
];
const setDone = () => { try{ localStorage.setItem("welcomeDone", "1"); localStorage.removeItem("restoredNew"); }catch(e){} };
let restored = false;
try{ restored = localStorage.getItem("restoredNew") === "1"; }catch(e){}
let box = null, card = null, hole = null, step = -1, afterTour = null;
const shown = el => el && !el.hidden && el.getClientRects().length > 0;
const steps = () => TOUR.filter(s => shown(document.getElementById(s.el)));
const val = v => typeof v === "function" ? v() : v;
function place(){
  if(!box) return;
  const list = steps(), s = list[step];
  box.classList.toggle("spot", !!s);
  if(!s){ hole.hidden = true; card.style.top = "50%"; card.style.bottom = "auto"; card.style.transform = "translate(-50%,-50%)"; return; }
  const el = document.getElementById(s.el), r = el.getBoundingClientRect(), pad = 6;
  hole.hidden = false;
  hole.style.borderRadius = getComputedStyle(el).borderRadius === "50%" ? "50%" : "14px";   // round buttons get a round spotlight
  Object.assign(hole.style, {left:(r.left - pad) + "px", top:(r.top - pad) + "px", width:(r.width + pad * 2) + "px", height:(r.height + pad * 2) + "px"});
  card.style.transform = "translateX(-50%)";
  if(r.top + r.height / 2 > innerHeight / 2){ card.style.top = "auto"; card.style.bottom = (innerHeight - r.top + pad + 12) + "px"; }
  else { card.style.bottom = "auto"; card.style.top = (r.bottom + pad + 12) + "px"; }
}
function render(){
  const list = steps(), s = list[step];
  if(step < 0){
    card.innerHTML = '<b id="tourTitle">Welcome to Sunstone</b><p>Want a quick look around? It takes about a minute.</p>' +
      '<div class="tourbtns"><button class="linkbtn tskip">Skip the tour</button><button class="go tnext">Show me around</button></div>';
  } else {
    card.innerHTML = '<small class="tourstep">' + (step + 1) + ' of ' + list.length + '</small><b id="tourTitle">' + val(s.t) + '</b><p>' + val(s.d) + '</p>' +
      '<div class="tourbtns"><button class="linkbtn tskip">Skip the tour</button>' + (step > 0 ? '<button class="tback">Back</button>' : '') +
      '<button class="go tnext">' + (step === list.length - 1 ? 'Done' : 'Next') + '</button></div>';
  }
  card.querySelector(".tskip").onclick = endTour;
  card.querySelector(".tnext").onclick = () => { if(step >= list.length - 1) endTour(); else { step++; render(); } };
  const back = card.querySelector(".tback"); if(back) back.onclick = () => { step--; render(); };
  place();
  card.querySelector(".tnext").focus();
}
function startTour(then){
  if(box) return;
  afterTour = then || null; step = -1;
  if(typeof setPanel === "function") setPanel("");
  box = document.createElement("div"); box.className = "tour";
  box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "tourTitle");
  hole = document.createElement("div"); hole.className = "tourhole"; hole.hidden = true;
  card = document.createElement("div"); card.className = "tourcard"; card.setAttribute("aria-live", "polite");
  box.append(hole, card); document.body.appendChild(box);
  addEventListener("resize", place); addEventListener("keydown", onKey);
  render();
}
function onKey(e){ if(e.key === "Escape") endTour(); }
function endTour(){
  if(!box) return;
  box.remove(); box = card = hole = null;
  removeEventListener("resize", place); removeEventListener("keydown", onKey);
  const then = afterTour; afterTour = null;
  if(then) then();
}
// shown once, after the tour (finished or skipped): how to use the map, then the Province's property lines disclaimer
function showDisclaimer(){
  const d = document.createElement("div");
  d.className = "nsprd"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "discTitle");
  d.innerHTML = '<div class="nsprdcard"><b id="discTitle">Before you head out</b>' +
    '<p>Sunstone is a guide, not a legal survey. Land and zone borders can be out of date or off by several metres, and GPS can drift. You are responsible for knowing where you are, getting permission on private land, and following Nova Scotia\u2019s ' + (Modes.hunt() ? 'hunting laws' : 'laws') + ' and safety rules. It\u2019s free and comes with no guarantee. Party spots and shooting arcs can be late or missing, so always identify your target and what\u2019s beyond it.</p>' +
    '<b class="discsub">Property lines</b>' + NSPRD_TEXT +
    '<p class="nsprdsmall">No accounts, ads or trackers. Shop links go to Amazon.ca. As an Amazon Associate I earn from qualifying purchases. More under Layers \u203a Legend \u203a Data sources.</p>' +
    '<div class="nsprdbtns"><button class="no">Continue without property lines</button><button class="go">I agree</button></div></div>';
  const done = ok => { d.remove(); setDone(); firstRun = false; nsprdAnswer(ok); };
  d.querySelector(".go").onclick = () => done(true);
  d.querySelector(".no").onclick = () => done(false);
  document.body.appendChild(d);
  d.querySelector(".go").focus();
}
const again = document.getElementById("tourAgain");
if(again) again.onclick = () => startTour();
if(Modes.ask) askModes(() => startTour(showDisclaimer));
else if(firstRun){ if(restored) showDisclaimer(); else startTour(showDisclaimer); }
}
// read by hunt.js (the extra hunting tools: legal hours, seasons, tracks, measure, forecast...), which loads after this file
var NSH = {offRestore, map, sheet, esc, fmtD, compassName, sunChip, alertBox, allMarkers, ecGrid, windLayer, wxProxy,
  get last(){ return last; }, get lastFix(){ return lastFix; }, get layerOn(){ return layerOn; },
  get markers(){ return markers; }, set markers(v){ markers = v; }};
}
