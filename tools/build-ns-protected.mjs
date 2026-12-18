// Rebuilds Nova Scotia's protected.geojson from sources licensed for commercial use with attribution.
// Runs in GitHub Actions (build-ns-protected.yml). Usage: node tools/build-ns-protected.mjs [survey]
//  - The Nova Scotia Protected Areas System (Nova Scotia Environment and Climate Change), Open Government Licence – Nova Scotia:
//    wilderness areas, nature reserves, provincial and national parks, national wildlife areas, land trust properties and easements
//  - Canadian Protected and Conserved Areas Database (ECCC), Open Government Licence – Canada: migratory bird sanctuaries,
//    and wildlife management areas or game sanctuaries if it lists them
//  - Canada Lands Survey System administrative boundaries (NRCan), Open Government Licence – Canada: First Nations reserves
// Wildlife management areas and game sanctuaries that no open dataset covers stay as they were (Nova Scotia Natural Resources
// and Renewables wildlife data); the build log says which.
import fs from "node:fs";
import {execFileSync} from "node:child_process";

const survey = process.argv[2] === "survey";
// survey of the Nova Scotia Topographic Database designated areas (OGL-NS): which kinds of area it holds
if(survey){
  const d = await getJson("https://data.novascotia.ca/api/geospatial/ty4r-gcnk?method=export&format=GeoJSON");
  const fs0 = d.features || [];
  console.log("NSTDB designated areas:", fs0.length, JSON.stringify(fs0[0]?.properties || {}).slice(0, 800));
  const vals = {};
  for(const f of fs0) for(const [k, v] of Object.entries(f.properties || {})){ (vals[k] = vals[k] || {}); const x = String(v ?? "").slice(0, 80); vals[k][x] = (vals[k][x] || 0) + 1; }
  for(const k in vals){ const n = Object.keys(vals[k]).length; console.log("  " + k + " (" + n + " values)", n <= 80 ? JSON.stringify(vals[k]) : ""); }
  for(const u of [SRC.clss, SRC.cpcad]) try{ await getJson(u + "?f=json", 2); console.log("  reachable", u); }catch(e){ console.log("  NOT reachable", e.message); }
  const geo = {}; for(const f of fs0){ const t = f.geometry?.type || "none"; geo[t] = (geo[t] || 0) + 1; } console.log("  geometry", JSON.stringify(geo));
  process.exit(0);
}
const TMP = "/tmp/nsprot"; fs.mkdirSync(TMP, {recursive:true});
const SRC = {
  nsPas: "https://data.novascotia.ca/api/geospatial/ticv-5du5?method=export&format=GeoJSON",
  cpcad: "https://maps-cartes.ec.gc.ca/arcgis/rest/services/CWS_SCF/CPCAD/MapServer/0",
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
  tally(kinds, t); out.push({type:"Feature", properties:{g, t, n}, geometry:f.geometry});
}
console.log("  kinds", JSON.stringify(kinds));
if(Object.keys(unknown).length) console.log("  NOT USED (no match):", JSON.stringify(unknown).slice(0, 3000));
for(const need of ["Wilderness area", "Nature reserve", "Provincial park", "Private land trust"])
  if(!kinds[need]) throw new Error("NS Protected Areas System gave no " + need + "; check the field values above");

// 2. CPCAD (OGL-Canada): migratory bird sanctuaries; WMAs, game sanctuaries and NWAs if listed
console.log("CPCAD");
const cp = await query(SRC.cpcad, {where:"LOC=7 AND BIOME='T'", fields:"NAME_E,TYPE_E,OWNER_TYPE", offset:0.00005, page:200});
const cpTypes = {}; for(const f of cp) tally(cpTypes, f.properties.TYPE_E + " / owner " + f.properties.OWNER_TYPE);
console.log("  types", JSON.stringify(cpTypes));
const fromCp = {};
for(const f of cp){
  const ty = String(f.properties.TYPE_E || ""), n = String(f.properties.NAME_E || "").trim();
  let t = null;
  if(/migratory bird/i.test(ty)) t = "Migratory bird sanctuary";
  else if(/national wildlife area/i.test(ty) && !kinds["National wildlife area"]) t = "National wildlife area";
  else if(/wildlife management area/i.test(ty)) t = "Wildlife management area";
  else if(/game sanctuary|wildlife sanctuary/i.test(ty)) t = "Game sanctuary";
  if(!t) continue;
  tally(fromCp, t); out.push({type:"Feature", properties:{g:"wma", t, n}, geometry:f.geometry});
}
console.log("  used", JSON.stringify(fromCp));
if(!fromCp["Migratory bird sanctuary"]) throw new Error("CPCAD gave no migratory bird sanctuaries for Nova Scotia");

// 3. Provincial wildlife management areas and game sanctuaries that CPCAD doesn't list: keep the existing shapes
const old = JSON.parse(fs.readFileSync("protected.geojson", "utf8")).features;
for(const t of ["Wildlife management area", "Game sanctuary"]){
  if(fromCp[t]) continue;
  const keep = old.filter(f => f.properties.t === t);
  console.log("  kept from the existing file (NS Natural Resources and Renewables):", t, keep.length);
  out.push(...keep);
}

// 4. First Nations reserves (CLSS, OGL-Canada), inside Nova Scotia
console.log("CLSS reserves");
const nsOutline = JSON.parse(fs.readFileSync("prov/canada.geojson", "utf8")).features.find(f => f.properties.c === "ns");
const inNs = g => { const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates; const r = polys[0][0]; let x = 0, y = 0; for(const c of r){ x += c[0]; y += c[1]; } x /= r.length; y /= r.length;
  if(!nsOutline) return x > -66.5 && x < -59.6 && y > 43.3 && y < 47.1 && !(y > 45.9 && x < -63.7);
  const P = nsOutline.geometry.type === "Polygon" ? [nsOutline.geometry.coordinates] : nsOutline.geometry.coordinates;
  return P.some(p => inRing(x, y, p[0])) || P.some(p => inRing(r[0][0], r[0][1], p[0])); };
const res = (await query(SRC.clss, {bbox:NS_BBOX, offset:0.00005, page:500})).filter(f => inNs(f.geometry));
if(res[0]) console.log("  fields", JSON.stringify(res[0].properties).slice(0, 400));
for(const f of res) out.push({type:"Feature", properties:{g:"fn", t:"First Nations reserve", n:String(f.properties.adminAreaNameEng || f.properties.ADMINAREANAMEENG || "").trim()}, geometry:f.geometry});
console.log("  reserves in Nova Scotia:", res.length);
if(res.length < 20) throw new Error("too few reserves");

const all = {}; for(const f of out) tally(all, f.properties.g + " / " + f.properties.t);
console.log("Result", out.length, JSON.stringify(all));
if(survey) process.exit(0);
fs.writeFileSync(TMP + "/prot.geojson", JSON.stringify({type:"FeatureCollection", features:out}));
execFileSync("npx", ["--no-install", "mapshaper", "-i", TMP + "/prot.geojson", "-clean", "-simplify", "interval=12", "keep-shapes",
  "-o", "protected.geojson", "format=geojson", "precision=0.00001"], {stdio:"inherit"});
console.log("protected.geojson", fs.statSync("protected.geojson").size);
