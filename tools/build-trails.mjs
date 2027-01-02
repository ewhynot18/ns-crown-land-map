// Builds two Nova Scotia map files from open data (run by .github/workflows/build-trails.yml):
//   trails.geojson - footpaths and hiking routes (OpenStreetMap, ODbL), plus trails the Province's topographic
//                    database has that OpenStreetMap doesn't (Open Government Licence - Nova Scotia). The offline
//                    street map only carries footpaths in its closest zoom levels, so this draws them from further out.
//   paddle.geojson - rapids, falls and dams (Province's topographic database) and boat launches (OpenStreetMap and
//                    Halifax Regional Municipality, Open Government Licence - Halifax)
// Because they mix in OpenStreetMap data, both files are offered under the ODbL.
import fs from "node:fs";
const UA = {"User-Agent":"ns-hunting-app data build (GitHub Actions)"};
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function get(url, opt = {}, tries = 4){
  for(let t = 1; ; t++){
    try{
      const r = await fetch(url, Object.assign({headers:UA, signal:AbortSignal.timeout(600000)}, opt));
      const text = await r.text();
      if(!r.ok) throw new Error("HTTP " + r.status + " " + text.slice(0, 150));
      const j = JSON.parse(text);
      if(j.error || j.errorCode) throw new Error(text.slice(0, 200));
      if(j.remark && /runtime error|timed out/i.test(j.remark)) throw new Error(j.remark);
      return j;
    }catch(e){ if(t >= tries) throw new Error(url.slice(0, 120) + " -> " + e.message); console.log("  retry", t, e.message.slice(0, 160)); await sleep(15000 * t); }
  }
}
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
async function overpass(q){
  let last;
  for(let t = 0; t < 6; t++){
    try{ return (await get(OVERPASS[t % OVERPASS.length], {method:"POST", body:new URLSearchParams({data:'[out:json][timeout:600][maxsize:1073741824];area["ISO3166-2"="CA-NS"]->.a;' + q})}, 1)).elements; }
    catch(e){ last = e; console.log("  Overpass:", e.message.slice(0, 160)); await sleep(30000); }
  }
  throw last;
}
const KX = 78700, KY = 111320;   // metres per degree near 45 N
const metres = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);
const round = p => [+p[0].toFixed(5), +p[1].toFixed(5)];
// Douglas-Peucker, tolerance in metres
function simplify(line, tol){
  if(line.length < 3) return line;
  const keep = new Uint8Array(line.length); keep[0] = keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while(stack.length){
    const [a, b] = stack.pop(), ax = line[a][0] * KX, ay = line[a][1] * KY, dx = line[b][0] * KX - ax, dy = line[b][1] * KY - ay, l2 = dx * dx + dy * dy;
    let far = 0, at = 0;
    for(let i = a + 1; i < b; i++){
      const px = line[i][0] * KX - ax, py = line[i][1] * KY - ay, t = l2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0, d = Math.hypot(px - t * dx, py - t * dy);
      if(d > far){ far = d; at = i; }
    }
    if(far > tol){ keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return line.filter((_, i) => keep[i]);
}
const tidy = l => simplify(l, 2).map(round).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
const coords = w => (w.geometry || []).map(g => [g.lon, g.lat]);
function need(n, least, what){ console.log("  " + what + ":", n); if(n < least) throw new Error("Too few " + what + " (" + n + ", expected at least " + least + "); keeping the old files"); }

console.log("OpenStreetMap trails");
const paths = (await overpass('way(area.a)["highway"~"^(path|footway|bridleway|steps|cycleway)$"];out tags geom;'))
  .filter(w => !/sidewalk|crossing/.test(w.tags.footway || "") && !/sidewalk|crossing/.test(w.tags.cycleway || "") && !/^(private|no)$/.test(w.tags.access || ""));
need(paths.length, 12000, "paths");
const routeWays = (await overpass('rel(area.a)["route"~"^(hiking|foot)$"];way(r)["highway"~"^(path|footway|bridleway|steps|cycleway|track|pedestrian|service)$"];out tags geom;'));
need(routeWays.length, 600, "hiking route ways");
const tracks = await overpass('way(area.a)["highway"="track"];out geom;');
need(tracks.length, 20000, "tracks (only to spot trails already on the map)");

console.log("Province's topographic trails");
const ns = (await get("https://data.novascotia.ca/resource/a6gf-w68e.geojson?$limit=20000&$where=" + encodeURIComponent("feat_code in('RRRDTR50','RRRDTR55','RRRDTRAD50')"))).features;
need(ns.length, 2000, "topographic trail pieces");
// a grid of points along everything OpenStreetMap has, to leave out topographic trails that are already there
const CELL = 0.0005, seen = new Set(), key = p => Math.floor(p[0] / CELL) + "," + Math.floor(p[1] / CELL);
const along = (line, step) => { const out = [line[0]]; for(let i = 1; i < line.length; i++){ const n = Math.ceil(metres(line[i - 1], line[i]) / step); for(let j = 1; j <= n; j++) out.push([line[i - 1][0] + (line[i][0] - line[i - 1][0]) * j / n, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * j / n]); } return out; };
for(const w of [...paths, ...routeWays, ...tracks]){ const l = coords(w); if(l.length > 1) for(const p of along(l, 15)) seen.add(key(p)); }
const nearOsm = p => { const x = Math.floor(p[0] / CELL), y = Math.floor(p[1] / CELL); for(let i = -1; i <= 1; i++) for(let j = -1; j <= 1; j++) if(seen.has((x + i) + "," + (y + j))) return true; return false; };
const extra = [];
for(const f of ns){
  const g = f.geometry; if(!g) continue;
  for(const l of g.type === "MultiLineString" ? g.coordinates : [g.coordinates]){
    const line = l.map(c => [c[0], c[1]]); if(line.length < 2) continue;
    const pts = along(line, 15);
    if(pts.filter(nearOsm).length / pts.length < 0.6) extra.push(line);
  }
}
console.log("  topographic trails OpenStreetMap doesn't have:", extra.length);

const routeIds = new Set(routeWays.map(w => w.id));
const lines = a => a.map(tidy).filter(l => l.length > 1);
const trails = [
  {type:"Feature", properties:{k:"route"}, geometry:{type:"MultiLineString", coordinates:lines(routeWays.map(coords))}},
  {type:"Feature", properties:{k:"foot"}, geometry:{type:"MultiLineString", coordinates:lines(paths.filter(w => !routeIds.has(w.id)).map(coords).concat(extra))}}
];

console.log("Rapids, falls and dams");
const SETS = [["rapids", "h8jb-hzrm", ["WARA40"]], ["rapids", "fpca-jrmt", ["WARA50"]], ["rapids", "458x-dmz3", ["WARA60"]],
  ["falls", "fpca-jrmt", ["WAFAL0", "WAFAR0"]], ["falls", "458x-dmz3", ["WAFA60"]],
  ["dam", "h8jb-hzrm", ["WADM40", "WADM43", "WADM44"]], ["dam", "fpca-jrmt", ["WADM50", "WADM54"]], ["dam", "458x-dmz3", ["WADM60"]]];
const points = [];
// one dot per thing: a dam or rapids is often mapped as both an area and a line
const add = (k, p, gap, extraProps) => { if(!points.some(q => q.k === k && metres(q.p, p) < gap)) points.push(Object.assign({k, p}, extraProps)); };
const middle = g => { const flat = []; const walk = a => { if(typeof a[0] === "number") flat.push(a); else a.forEach(walk); }; walk(g.coordinates);
  const cx = flat.reduce((s, c) => s + c[0], 0) / flat.length, cy = flat.reduce((s, c) => s + c[1], 0) / flat.length;
  return flat.reduce((best, c) => metres(c, [cx, cy]) < metres(best, [cx, cy]) ? c : best, flat[0]); };
for(const [k, id, codes] of SETS){
  const d = await get("https://data.novascotia.ca/resource/" + id + ".geojson?$limit=50000&$where=" + encodeURIComponent("feat_code in(" + codes.map(c => "'" + c + "'").join(",") + ")"));
  console.log("  " + k, id, d.features.length);
  for(const f of d.features) if(f.geometry) add(k, middle(f.geometry), 60);
}
for(const [k, least] of [["rapids", 300], ["falls", 100], ["dam", 300]]) need(points.filter(p => p.k === k).length, least, k + " places");

console.log("Boat launches");
const slips = await overpass('nwr(area.a)["leisure"="slipway"];out tags center;');
for(const s of slips){ if(/^(private|no)$/.test(s.tags.access || "")) continue; const p = s.center ? [s.center.lon, s.center.lat] : [s.lon, s.lat]; add("launch", p, 75, {n:s.tags.name || "", s:"osm"}); }
need(points.filter(p => p.k === "launch").length, 150, "OpenStreetMap launches");
const HRM = "https://services2.arcgis.com/11XBiaBYA9Ep0yNJ/arcgis/rest/services/Boat_Facilities/FeatureServer/0";
const info = await get(HRM + "?f=json");
const named = f => Object.fromEntries((info.fields.find(x => x.name === f)?.domain?.codedValues || []).map(c => [c.code, c.name]));
const codeName = named("ASSETCODE"), statName = named("ASSETSTAT");
const hrm = (await get(HRM + "/query?where=1%3D1&outFields=ASSETCODE,ASSETSTAT,LOCATION&outSR=4326&f=geojson")).features
  .filter(f => /launch/i.test(codeName[f.properties.ASSETCODE] || f.properties.ASSETCODE) && /^in service/i.test(statName[f.properties.ASSETSTAT] || f.properties.ASSETSTAT) && f.geometry);
need(hrm.length, 15, "Halifax launches");
const hrmName = s => /^ADD:|;/.test(s || "") ? "" : String(s || "");   // some entries are internal address notes
for(const f of hrm){
  const p = middle(f.geometry), name = hrmName(f.properties.LOCATION);
  // Halifax's own record replaces an OpenStreetMap dot on the same ramp
  const i = points.findIndex(q => q.k === "launch" && q.s === "osm" && metres(q.p, p) < 75);
  if(i >= 0) points.splice(i, 1);
  add("launch", p, 30, {n:name, s:"hrm"});
}

const fc = features => JSON.stringify({type:"FeatureCollection", features});
fs.writeFileSync("trails.geojson", fc(trails));
fs.writeFileSync("paddle.geojson", fc(points.map(q => ({type:"Feature", properties:Object.assign({k:q.k}, q.n ? {n:q.n} : {}, q.s ? {s:q.s} : {}), geometry:{type:"Point", coordinates:round(q.p)}}))));
for(const f of ["trails.geojson", "paddle.geojson"]) console.log(f, fs.statSync(f).size, "bytes");
console.log("trail lines", trails.map(t => t.properties.k + " " + t.geometry.coordinates.length).join(", "), "| points", ["rapids", "falls", "dam", "launch"].map(k => k + " " + points.filter(p => p.k === k).length).join(", "));
