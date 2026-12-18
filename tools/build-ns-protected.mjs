// Rebuilds Nova Scotia's protected.geojson from sources licensed for commercial use with attribution.
// Runs in GitHub Actions (build-ns-protected.yml). Usage: node tools/build-ns-protected.mjs [survey]
//  - The Nova Scotia Protected Areas System (Nova Scotia Environment and Climate Change), Open Government Licence – Nova Scotia:
//    wilderness areas, nature reserves, provincial and national parks, national wildlife areas, land trust properties and easements
//  - Canada Lands Survey System administrative boundaries (NRCan), Open Government Licence – Canada: First Nations reserves
// Provincial parks, wildlife management areas, game sanctuaries and migratory bird sanctuaries stay as they were
// (Nova Scotia Natural Resources and Renewables' map data; the bird sanctuaries are federal), since no open dataset covers them all.
import fs from "node:fs";
import {execFileSync} from "node:child_process";

const survey = process.argv[2] === "survey";
const TMP = "/tmp/nsprot"; fs.mkdirSync(TMP, {recursive:true});
const SRC = {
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

// 2. Provincial parks, provincial wildlife management areas, game sanctuaries and migratory bird sanctuaries:
// no open dataset covers all of them, so the existing shapes stay (Nova Scotia Natural Resources and Renewables'
// own map data; migratory bird sanctuaries are Environment and Climate Change Canada's). The NS Protected Areas System
// lists only some provincial parks, so its parks are used only where the existing file has none of that name.
// the shapes kept are read from the last NovaRoc-based file (BASE, written by the workflow from a fixed commit), so re-runs don't degrade them
const old = JSON.parse(fs.readFileSync(process.env.BASE || "protected.geojson", "utf8")).features;
const KEEP = ["Provincial park", "Wildlife management area", "Game sanctuary", "Migratory bird sanctuary"];
const kept = {};
for(const f of old) if(KEEP.includes(f.properties.t)){ tally(kept, f.properties.t); out.push(f); }
console.log("Kept from the existing file:", JSON.stringify(kept));
const oldParks = new Set(old.filter(f => f.properties.t === "Provincial park").map(f => String(f.properties.n).toLowerCase().replace(/ provincial park.*$/, "").trim()));
for(let i = out.length - 1; i >= 0; i--){
  const p = out[i].properties;
  if(p.t === "Provincial park" && out[i].__pas && oldParks.has(String(p.n).toLowerCase().replace(/ provincial park.*$/, "").trim())) out.splice(i, 1);
}

// 4. First Nations reserves (CLSS, OGL-Canada), inside Nova Scotia
console.log("CLSS reserves");
// in Nova Scotia = inside the box and not inside a neighbouring province's outline (the coarse NS outline leaves out
// lake shores such as the Bras d'Or, so testing against it would drop reserves like Eskasoni)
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
