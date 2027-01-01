// Rebuilds Nova Scotia's protected.geojson from sources licensed for commercial use with attribution.
// Runs in GitHub Actions (build-ns-protected.yml). Usage: node tools/build-ns-protected.mjs [survey]
//  - The Nova Scotia Protected Areas System (Nova Scotia Environment and Climate Change), Open Government Licence – Nova Scotia:
//    wilderness areas, nature reserves, provincial and national parks, national wildlife areas, land trust properties and easements
//  - Canada Lands Survey System administrative boundaries (NRCan), Open Government Licence – Canada: First Nations reserves
//  - Nova Scotia Topographic Database, Delimiters (line layer of boundaries), Open Government Licence – Nova Scotia:
//    provincial parks, wildlife management areas, game sanctuaries and migratory bird sanctuaries
//  - Canadian Protected and Conserved Areas Database (ECCC), Open Government Licence – Canada: the Valleyview
//    Provincial Park addition, which the Province's delimiter layer doesn't have
import fs from "node:fs";
import {execFileSync} from "node:child_process";

const survey = process.argv[2] === "survey";
const TMP = "/tmp/nsprot"; fs.mkdirSync(TMP, {recursive:true});
const SRC = {
  delim: "https://data.novascotia.ca/api/geospatial/k3u4-5mnw?method=export&format=GeoJSON",
  cpcad: "https://maps-cartes.ec.gc.ca/arcgis/rest/services/CWS_SCF/CPCAD/MapServer/0",
  nsPas: "https://data.novascotia.ca/api/geospatial/ticv-5du5?method=export&format=GeoJSON",
    clss: "https://proxyinternet.nrcan-rncan.gc.ca/arcgis/rest/services/CLSS-SATC/CLSS_Administrative_Boundaries/MapServer/0"
};
const NS_BBOX = [-66.5, 43.3, -59.6, 47.1];

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url, tries = 5){
  for(let t = 1; ; t++){
    try{
      const r = await fetch(url, {headers:{"User-Agent":"ns-hunting-app data build (GitHub Actions)"}, signal:AbortSignal.timeout(300000)});
      if(!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      if(j.error) throw new Error(JSON.stringify(j.error).slice(0, 300));
      return j;
    }catch(e){
      if(t >= tries) throw new Error(url.slice(0, 200) + " -> " + e.message);
      console.log("  retry", t, e.message); await sleep(3000 * t);
    }
  }
}
function ringArea(r){ let a = 0; for(let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; }
function inRing(x, y, r){ let c = false; for(let i = 0, j = r.length - 1; i < r.length; j = i++){ const [xi, yi] = r[i], [xj, yj] = r[j]; if((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function esriToGeom(g){
  if(!g || !g.rings) return null;
  const polys = [], holes = [];
  for(const r of g.rings){ if(r.length < 4) continue; (ringArea(r) < 0 ? polys : holes).push(r); }
  const out = polys.map(r => [r]);
  for(const h of holes){ const host = out.find(p => inRing(h[0][0], h[0][1], p[0])); if(host) host.push(h); else out.push([h.slice().reverse()]); }
  if(!out.length) return null;
  return out.length === 1 ? {type:"Polygon", coordinates:out[0]} : {type:"MultiPolygon", coordinates:out};
}
async function query(layer, {where = "1=1", fields = "*", offset = 0, page = 500, bbox = null} = {}){
  const info = await getJson(layer + "?f=json");
  const max = Math.min(page, info.maxRecordCount || page);
  const idField = (info.fields || []).find(f => f.type === "esriFieldTypeOID")?.name || "OBJECTID";
  const feats = [];
  for(let start = 0; ; start += max){
    const p = new URLSearchParams({where, outFields:fields, returnGeometry:"true", outSR:"4326", f:"json",
      orderByFields:idField, resultOffset:String(start), resultRecordCount:String(max), geometryPrecision:"6"});
    if(offset) p.set("maxAllowableOffset", String(offset));
    if(bbox){ p.set("geometry", bbox.join(",")); p.set("geometryType", "esriGeometryEnvelope"); p.set("inSR", "4326"); p.set("spatialRel", "esriSpatialRelIntersects"); }
    const j = await getJson(layer + "/query?" + p);
    for(const f of j.features || []) feats.push({type:"Feature", properties:f.attributes || {}, geometry:esriToGeom(f.geometry)});
    if(!(j.features || []).length || (!j.exceededTransferLimit && j.features.length < max)) break;
  }
  console.log("  " + layer.split("/services/")[1] + ": " + feats.length + " features");
  return feats.filter(f => f.geometry);
}
// CLSS names come in capitals: ESKASONI INDIAN RESERVE NO. 3 -> Eskasoni Indian Reserve No. 3
const titleCase = s => s.toLowerCase().replace(/(^|[\s(\-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/'S\b/g, "'s");
const polyOnly = f => f.geometry && /Polygon/.test(f.geometry.type);
const tally = (m, k) => { m[k] = (m[k] || 0) + 1; };
const out = [];

// 1. Nova Scotia Protected Areas System (OGL-NS)
console.log("NS Protected Areas System");
const pas = await getJson(SRC.nsPas);
const pasF = (pas.features || []).filter(polyOnly);
console.log("  features:", pasF.length, " fields:", JSON.stringify(pasF[0]?.properties || {}).slice(0, 600));
const nameKey = "pro_name";
console.log("  name field:", nameKey);
const kinds = {}, unknown = {};
const values = p => Object.entries(p).filter(([k]) => k !== nameKey).map(([, v]) => String(v ?? "")).join(" | ");
for(const f of pasF){
  const p = f.properties, s = values(p), n = String(p[nameKey] || "").trim();
  let g, t;
  if(/wilderness/i.test(s)){ g = "wild"; t = "Wilderness area"; }
  else if(/nature reserve/i.test(s)){ g = "wild"; t = "Nature reserve"; }
  else if(/national wildlife area/i.test(s)){ g = "wma"; t = "National wildlife area"; }
  else if(/national park|park reserve|parks canada/i.test(s)){ g = "park"; t = "National park"; }
  else if(/provincial park|park reserve|\bpark\b/i.test(s)){ g = "park"; t = "Provincial park"; }
  else if(/trust|easement|conservancy|private|ngo|land trust|non-?government/i.test(s)){ g = "trust"; t = "Private land trust"; }
  else { tally(unknown, s.slice(0, 160)); continue; }
  tally(kinds, t); out.push({type:"Feature", properties:{g, t, n}, geometry:f.geometry, __pas:true});
}
console.log("  kinds", JSON.stringify(kinds));
if(Object.keys(unknown).length) console.log("  NOT USED (no match):", JSON.stringify(unknown).slice(0, 3000));
for(const need of ["Wilderness area", "Nature reserve", "Provincial park", "Private land trust"])
  if(!kinds[need]) throw new Error("NS Protected Areas System gave no " + need + "; check the field values above");

// 2. Provincial parks, wildlife management areas, game sanctuaries and migratory bird sanctuaries (OGL-NS).
// The layer holds boundary lines: the pieces of each named area are joined end to end into rings, and a ring inside
// another is a hole.
console.log("NS Topographic Database delimiters");
const delim = await getJson(SRC.delim);
const near = (a, b) => Math.abs(a[0] - b[0]) < 2e-5 && Math.abs(a[1] - b[1]) < 2e-5;
function joinRings(lines, label){
  const seen = new Set(), segs = [];
  for(const l of lines){ const k = JSON.stringify(l), k2 = JSON.stringify(l.slice().reverse()); if(seen.has(k) || seen.has(k2)) continue; seen.add(k); segs.push(l.slice()); }
  const rings = [];
  while(segs.length){
    let r = segs.pop(), grew = true;
    while(grew && !near(r[0], r[r.length - 1])){
      grew = false;
      for(let i = 0; i < segs.length; i++){
        const s = segs[i], end = r[r.length - 1];
        if(near(end, s[0])) r = r.concat(s.slice(1));
        else if(near(end, s[s.length - 1])) r = r.concat(s.slice().reverse().slice(1));
        else if(near(r[0], s[s.length - 1])) r = s.slice(0, -1).concat(r);
        else if(near(r[0], s[0])) r = s.slice().reverse().slice(0, -1).concat(r);
        else continue;
        segs.splice(i, 1); grew = true; break;
      }
    }
    const a = r[0], z = r[r.length - 1];
    if(a[0] !== z[0] || a[1] !== z[1]){
      if(!near(a, z)) console.log("  open boundary closed with a straight line:", label, "gap about", Math.round(Math.hypot((a[0] - z[0]) * 78700, (a[1] - z[1]) * 111320)), "m");
      r.push(a);
    }
    if(r.length > 3) rings.push(r);
  }
  return rings;
}
function ringsToGeom(rings){
  rings.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)));
  const within = (a, b) => { const step = Math.max(1, Math.floor(a.length / 15)); let n = 0, c = 0; for(let i = 0; i < a.length - 1; i += step){ n++; if(inRing(a[i][0], a[i][1], b)) c++; } return c > n / 2; };
  const polys = [], placed = [];
  for(const r of rings){
    const hosts = placed.filter(h => within(r, h.ring));
    if(hosts.length % 2) hosts[hosts.length - 1].poly.push(r); else polys.push([r]);
    placed.push({ring:r, poly:hosts.length % 2 ? null : polys[polys.length - 1]});
  }
  if(!polys.length) return null;
  return polys.length === 1 ? {type:"Polygon", coordinates:polys[0]} : {type:"MultiPolygon", coordinates:polys};
}
const groups = new Map(), skipped = {};
for(const f of delim.features || []){
  if(!f.geometry || !/LineString/.test(f.geometry.type)) continue;
  const code = f.properties.feat_code, name = String(f.properties.name || "").trim().replace(/\s+/g, " ");
  let t = null, g = "wma", n = name;
  if(code === "DLPKPR50" && name){ g = "park"; t = "Provincial park"; }
  else if(code === "DLGM50"){
    if(/wildlife management area/i.test(name)) t = "Wildlife management area";
    else if(/game sanctuary/i.test(name)) t = "Game sanctuary";
    else if(/bird sanctuary/i.test(name)){ t = "Migratory bird sanctuary"; n = name.replace(/^.*\//, "").replace(/\s*(migratory )?bird sanctuary.*$/i, "") + ": Migratory Bird Sanctuary"; }
  }
  if(!t){ if(code === "DLGM50" || code === "DLPKPR50") tally(skipped, code + " " + (name || "(no name)")); continue; }
  const key = t + "|" + name;   // by the layer's own name: overlapping areas joined together would cancel out
  if(!groups.has(key)) groups.set(key, {g, t, n, lines:[]});
  groups.get(key).lines.push(...(f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates));
}
console.log("  not used:", JSON.stringify(skipped));
const open = [], found = {};
for(const {g, t, n, lines} of groups.values()){
  const geometry = ringsToGeom(joinRings(lines, n));
  if(!geometry){ console.log("  no area from", n); continue; }
  tally(found, t); open.push({type:"Feature", properties:{g, t, n}, geometry});
}
console.log("  areas:", JSON.stringify(found));
for(const [t, least] of [["Provincial park", 100], ["Wildlife management area", 14], ["Game sanctuary", 10], ["Migratory bird sanctuary", 8]])
  if(!(found[t] >= least)) throw new Error("Delimiters gave " + (found[t] || 0) + " of " + t + ", expected at least " + least);
console.log("  game sanctuaries:", open.filter(f => f.properties.t === "Game sanctuary").map(f => f.properties.n).join("; "));
console.log("  bird sanctuaries:", open.filter(f => f.properties.t === "Migratory bird sanctuary").map(f => f.properties.n).join("; "));

const parts = geom => geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
const insideGeom = (x, y, geom) => parts(geom).some(p => p.filter(r => inRing(x, y, r)).length % 2 === 1);
function coveredShare(geom, by){
  const pts = parts(geom).flatMap(p => p[0]);
  const [x0, y0, x1, y1] = pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [999, 999, -999, -999]);
  let n = 0, c = 0;
  for(let i = 0; i < 60; i++) for(let j = 0; j < 60; j++){
    const x = x0 + (x1 - x0) * (i + 0.5) / 60, y = y0 + (y1 - y0) * (j + 0.5) / 60;
    if(!insideGeom(x, y, geom)) continue;
    n++; if(by.some(f => insideGeom(x, y, f.geometry))) c++;
  }
  return n ? c / n : 0;
}
// an area mapped twice under two names (Amherst Point is also listed with the National Wildlife Area) is drawn once
for(let i = open.length - 1; i >= 0; i--){
  const f = open[i], twins = open.filter(o => o !== f && o.properties.t === f.properties.t && o.properties.n === f.properties.n);
  if(twins.length && coveredShare(f.geometry, twins) >= 0.9){ console.log("  drawn once:", f.properties.n); open.splice(i, 1); }
}

// The NS Protected Areas System lists some provincial parks too: drop those the delimiters already show.
const openParks = open.filter(f => f.properties.t === "Provincial park");
const bare = s => String(s).toLowerCase().replace(/ (memorial )?provincial park.*$/, "").trim();
const openNames = new Set(openParks.map(f => bare(f.properties.n)));
for(let i = out.length - 1; i >= 0; i--){
  const f = out[i];
  if(f.properties.t !== "Provincial park" || !f.__pas) continue;
  const share = coveredShare(f.geometry, openParks);
  if(share >= 0.9 || (openNames.has(bare(f.properties.n)) && share >= 0.5)) out.splice(i, 1);
  else console.log("  kept from the Protected Areas System:", f.properties.n, "(" + Math.round(share * 100) + "% in the delimiters)");
}
out.push(...open);

// 3. The part of Valleyview Provincial Park the delimiters don't have (CPCAD, OGL-Canada)
const add = await query(SRC.cpcad, {where:"NAME_E='Valleyview Provincial Park Addition'"});
if(!add.length) throw new Error("CPCAD gave no Valleyview Provincial Park Addition");
for(const f of add) out.push({type:"Feature", properties:{g:"park", t:"Provincial park", n:"Valleyview Provincial Park"}, geometry:f.geometry});

// 4. First Nations reserves (CLSS, OGL-Canada), inside Nova Scotia
console.log("CLSS reserves");
// in Nova Scotia = inside the box and not inside a neighbouring province's outline (the coarse NS outline leaves out
// lake shores such as the Bras d'Or, so testing against it would drop reserves like Eskasoni)
const old = JSON.parse(fs.readFileSync("protected.geojson", "utf8")).features;   // only if CLSS can't be read
const others = JSON.parse(fs.readFileSync("prov/canada.geojson", "utf8")).features.filter(f => ["nb", "pe", "qc", "nl"].includes(f.properties.c));
const inside = (x, y, g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates).some(p => inRing(x, y, p[0]));
const inNs = g => { const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates; const r = polys[0][0]; let x = 0, y = 0; for(const c of r){ x += c[0]; y += c[1]; } x /= r.length; y /= r.length;
  return x > NS_BBOX[0] && x < NS_BBOX[2] && y > NS_BBOX[1] && y < NS_BBOX[3] && !others.some(o => inside(x, y, o.geometry)); };
let res = [];
try{ const all = await query(SRC.clss, {bbox:NS_BBOX, offset:0.00005, page:500}); res = all.filter(f => inNs(f.geometry));
  console.log("  left out (outside NS):", all.filter(f => !inNs(f.geometry)).map(f => f.properties.adminAreaNameEng || f.properties.ADMINAREANAMEENG).join("; ")); }catch(e){ console.log("  CLSS not reachable:", e.message); }
if(res[0]) console.log("  fields", JSON.stringify(res[0].properties).slice(0, 400));
for(const f of res) out.push({type:"Feature", properties:{g:"fn", t:"First Nations reserve", n:titleCase(String(f.properties.adminAreaNameEng || f.properties.ADMINAREANAMEENG || "").trim())}, geometry:f.geometry});
console.log("  reserves in Nova Scotia:", res.length);
if(res.length < 40){ const k = old.filter(f => f.properties.g === "fn"); console.log("  CLSS gave too few; keeping the existing", k.length, "reserves"); out.push(...k); }

for(const f of out) delete f.__pas;
const all = {}; for(const f of out) tally(all, f.properties.g + " / " + f.properties.t);
console.log("Result", out.length, JSON.stringify(all));
if(survey) process.exit(0);
fs.writeFileSync(TMP + "/prot.geojson", JSON.stringify({type:"FeatureCollection", features:out}));
execFileSync("npx", ["--no-install", "mapshaper", "-i", TMP + "/prot.geojson", "-simplify", "interval=12", "keep-shapes",
  "-o", "protected.geojson", "format=geojson", "precision=0.00001"], {stdio:"inherit"});
console.log("protected.geojson", fs.statSync("protected.geojson").size);
