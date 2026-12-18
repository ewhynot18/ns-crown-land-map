// Builds the per-province data packs in prov/ from open government map services.
// Runs in GitHub Actions (build-provinces.yml); every source here is licensed for commercial use with attribution
// (see SOURCES below and README). Usage: node tools/build-provinces.mjs [survey] nb pe ...
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";

const OUT = "prov";
const TMP = "/tmp/provbuild";
fs.mkdirSync(TMP, {recursive:true});
fs.mkdirSync(OUT, {recursive:true});

// StatCan PRUID, CPCAD LOC code
const PROVINCES = {
  nl:{n:"Newfoundland and Labrador", pr:10, loc:5}, pe:{n:"Prince Edward Island", pr:11, loc:10}, ns:{n:"Nova Scotia", pr:12, loc:7},
  nb:{n:"New Brunswick", pr:13, loc:4}, qc:{n:"Quebec", pr:24, loc:11}, on:{n:"Ontario", pr:35, loc:9}, mb:{n:"Manitoba", pr:46, loc:3},
  sk:{n:"Saskatchewan", pr:47, loc:12}, ab:{n:"Alberta", pr:48, loc:1}, bc:{n:"British Columbia", pr:59, loc:2},
  yt:{n:"Yukon", pr:60, loc:13}, nt:{n:"Northwest Territories", pr:61, loc:6}, nu:{n:"Nunavut", pr:62, loc:8}
};

const SRC = {
  statcan: "https://geo.statcan.gc.ca/geo_wa/rest/services/2021/Cartographic_boundary_files/MapServer/0",
  cpcad: "https://maps-cartes.ec.gc.ca/arcgis/rest/services/CWS_SCF/CPCAD/MapServer/0",
  clss: "https://proxyinternet.nrcan-rncan.gc.ca/arcgis/rest/services/CLSS-SATC/CLSS_Administrative_Boundaries/MapServer/0",
  nbCrown: "https://gis-erd-der.gnb.ca/server/rest/services/OpenData/Crown_Lands/FeatureServer/0",
  nbWmz: "https://gis-erd-der.gnb.ca/server/rest/services/OpenData/WMZ/FeatureServer/0",
  nbRefuge: "https://gis-erd-der.gnb.ca/server/rest/services/OpenData/WildlifeRefuge/FeatureServer",
  // Ontario (Open Government Licence - Ontario)
  onWmu: "https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open05/MapServer/5",
  onCgp: "https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open05/MapServer/7",
  onCrown: "https://ws.lioservices.lrc.gov.on.ca/arcgis2/rest/services/LIO_OPEN_DATA/LIO_Open08/MapServer/34",
  // Manitoba (OpenMB Information and Data Use Licence)
  mbGha: "https://services.arcgis.com/mMUesHYPkXjaFGfS/arcgis/rest/services/Manitoba_Game_Hunting_Areas/FeatureServer/0",
  // Saskatchewan (Standard Unrestricted Use Data Licence v2.0)
  skWmz: "https://services3.arcgis.com/zcv98lgAl8xQ04cW/arcgis/rest/services/Wildlife_Management_Zones/FeatureServer/0",
  // Alberta (Open Government Licence - Alberta)
  abWmu: "https://geospatial.alberta.ca/mimas/rest/services/boundaries/fishwild_wildlife_mgmt_unit_public/FeatureServer/0",
  // British Columbia (Open Government Licence - British Columbia)
  bcWmu: "https://delivery.maps.gov.bc.ca/arcgis/rest/services/mpcm/bcgwpub/MapServer/205",
  // Yukon (Open Government Licence - Yukon)
  ytGma: "https://mapservices.gov.yk.ca/arcgis/rest/services/GeoYukon/GY_AdministrativeBoundaries/MapServer/7"
};
// hunting zones per province: layer and the field that holds the zone's number
const ZONES = {
  on:{url:SRC.onWmu, field:"OFFICIAL_NAME"}, mb:{url:SRC.mbGha, field:"GHA"}, sk:{url:SRC.skWmz, field:"ZONE_NUM"},
  ab:{url:SRC.abWmu, field:"WMUNIT_CODE", fix:v => String(parseInt(v, 10))}, bc:{url:SRC.bcWmu, field:"WILDLIFE_MGMT_UNIT_ID"},
  yt:{url:SRC.ytGma, field:"GAME_MGMT_AREA_ID"}
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJson(url, tries = 5){
  for(let t = 1; ; t++){
    try{
      const r = await fetch(url, {headers:{"User-Agent":"ns-hunting-app data build (GitHub Actions)"}, signal:AbortSignal.timeout(180000)});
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

// Esri JSON polygon rings -> GeoJSON (outer rings clockwise, holes counter-clockwise)
function ringArea(r){ let a = 0; for(let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; }
function inRing(x, y, r){ let c = false; for(let i = 0, j = r.length - 1; i < r.length; j = i++){ const [xi, yi] = r[i], [xj, yj] = r[j]; if((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
function esriToGeom(g){
  if(!g) return null;
  if(g.rings){
    const polys = [], holes = [];
    for(const r of g.rings){ if(r.length < 4) continue; (ringArea(r) < 0 ? polys : holes).push(r); }
    const out = polys.map(r => [r]);
    for(const h of holes){
      const host = out.find(p => inRing(h[0][0], h[0][1], p[0]));
      if(host) host.push(h); else out.push([h.slice().reverse()]);
    }
    if(!out.length) return null;
    return out.length === 1 ? {type:"Polygon", coordinates:out[0]} : {type:"MultiPolygon", coordinates:out};
  }
  if(g.paths) return {type:"MultiLineString", coordinates:g.paths};
  if(g.x != null) return {type:"Point", coordinates:[g.x, g.y]};
  return null;
}

// paged query of an ArcGIS layer, returned as GeoJSON features (lon/lat)
async function query(layer, {where = "1=1", fields = "*", offset = 0, page = 500, bbox = null, geometry = true} = {}){
  const info = await getJson(layer + "?f=json");
  const max = Math.min(page, info.maxRecordCount || page);
  const idField = (info.fields || []).find(f => f.type === "esriFieldTypeOID")?.name || "OBJECTID";
  const feats = [];
  for(let start = 0; ; start += max){
    const p = new URLSearchParams({where, outFields:fields, returnGeometry:String(geometry), outSR:"4326", f:"json",
      orderByFields:idField, resultOffset:String(start), resultRecordCount:String(max), geometryPrecision:"6"});
    if(offset) p.set("maxAllowableOffset", String(offset));
    if(bbox){ p.set("geometry", bbox.join(",")); p.set("geometryType", "esriGeometryEnvelope"); p.set("inSR", "4326"); p.set("spatialRel", "esriSpatialRelIntersects"); }
    const j = await getJson(layer + "/query?" + p);
    for(const f of j.features || []) feats.push({type:"Feature", properties:f.attributes || {}, geometry:esriToGeom(f.geometry)});
    process.stdout.write("  " + feats.length + "\r");
    if(!(j.features || []).length || (!j.exceededTransferLimit && j.features.length < max)) break;
  }
  console.log("  " + layer.split("/services/")[1] + ": " + feats.length + " features");
  return {info, feats: feats.filter(f => f.geometry)};
}

function writeTmp(name, feats){ const f = path.join(TMP, name + ".geojson"); fs.writeFileSync(f, JSON.stringify({type:"FeatureCollection", features:feats})); return f; }
// simplify, tidy and write with 5 decimals (about 1 m)
function shape(inFile, outFile, {interval = 12, extra = []} = {}){
  execFileSync("npx", ["--no-install", "mapshaper", "-i", inFile, "-clean", "-simplify", "interval=" + interval, "keep-shapes", ...extra,
    "-o", outFile, "format=geojson", "precision=0.00001"], {stdio:"inherit"});
  return fs.statSync(outFile).size;
}
function bboxOf(feats){
  const b = [180, 90, -180, -90];
  const walk = c => { if(typeof c[0] === "number"){ b[0] = Math.min(b[0], c[0]); b[1] = Math.min(b[1], c[1]); b[2] = Math.max(b[2], c[0]); b[3] = Math.max(b[3], c[1]); } else c.forEach(walk); };
  for(const f of feats) walk(f.geometry.coordinates);
  return b;
}
function pointIn(x, y, g){
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  return polys.some(p => inRing(x, y, p[0]) && !p.slice(1).some(h => inRing(x, y, h)));
}
// a point inside (or on) the shape, for deciding which province it belongs to
function samplePoint(g){
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : null;
  if(!polys) return g.coordinates;
  let best = polys[0], ba = 0;
  for(const p of polys){ const a = Math.abs(ringArea(p[0])); if(a > ba){ ba = a; best = p; } }
  const r = best[0]; let x = 0, y = 0; for(const c of r){ x += c[0]; y += c[1]; } x /= r.length; y /= r.length;
  return inRing(x, y, r) ? [x, y] : r[0];
}

const args = process.argv.slice(2);
const survey = args[0] === "survey"; if(survey) args.shift();
const want = args.length ? args : ["nb", "pe"];
const index = fs.existsSync(OUT + "/index.json") ? JSON.parse(fs.readFileSync(OUT + "/index.json", "utf8")) : {provinces:{}};
const today = new Date().toISOString().slice(0, 10);

// 1. Province and territory outlines (Statistics Canada cartographic boundaries)
console.log("Outlines");
const outl = (await query(SRC.statcan, {fields:"PRUID,PRENAME", offset:0.0005, page:4})).feats;
const outline = {};
for(const f of outl){ const c = Object.keys(PROVINCES).find(k => PROVINCES[k].pr === +f.properties.PRUID); if(c) outline[c] = f.geometry; }
if(!survey){
  const f = writeTmp("canada", outl.map(f => { const c = Object.keys(PROVINCES).find(k => PROVINCES[k].pr === +f.properties.PRUID); return {type:"Feature", properties:{c, n:PROVINCES[c].n}, geometry:f.geometry}; }));
  // coarse (about 1.5 km), small islands dropped: for shading provinces not loaded yet and knowing roughly where you are.
  // Each pack also has its own finer outline (about 150 m) for deciding which side of a border a spot is on.
  shape(f, OUT + "/canada.geojson", {interval:1500, extra:["-filter-islands", "min-area=40km2", "remove-empty"]});
  console.log("  canada.geojson", fs.statSync(OUT + "/canada.geojson").size);
}
function provinceOf(g){ const [x, y] = samplePoint(g); return Object.keys(outline).find(c => pointIn(x, y, outline[c])); }

// CPCAD kinds, as the app groups them:
// np national park, nwa national wildlife area, mbs migratory bird sanctuary (federal rules the app can state),
// pp provincial/territorial park, gov other government-held protected land, priv private or charity land, fed other federal land
function cpcadKind(a){
  const t = (a.TYPE_E || "").toLowerCase(), o = +a.OWNER_TYPE;
  if(/national park/.test(t)) return "np";
  if(/national wildlife area/.test(t)) return "nwa";
  if(/migratory bird/.test(t)) return "mbs";
  if(/provincial park|territorial park/.test(t)) return "pp";
  if(o === 1) return "fed";
  if(o === 2 || o === 3) return "gov";
  return "priv";
}

const credits = {nb:["nb", "cpcad", "clss", "statcan"], pe:["cpcad", "clss", "statcan"],
  on:["on", "cpcad", "clss", "statcan"], mb:["mb", "cpcad", "clss", "statcan"], sk:["sk", "cpcad", "clss", "statcan"],
  ab:["ab", "cpcad", "clss", "statcan"], bc:["bc", "cpcad", "clss", "statcan"], yt:["yt", "cpcad", "clss", "statcan"]};

// big provinces and territories: coarser shapes so a pack stays a reasonable download on a phone
const NORTH = new Set(["yt", "nt", "nu"]);
const BIG = new Set(["nl", "qc", "on", "mb", "sk", "ab", "bc", "yt", "nt", "nu"]);
const failed = [];
for(const c of want){
  const P = PROVINCES[c]; if(!P) throw new Error("unknown province " + c);
  console.log("== " + P.n);
  try{ await buildOne(c, P); }catch(e){ console.log("  FAILED " + c + ": " + e.message); failed.push(c); }
}
if(failed.length) console.log("Failed: " + failed.join(" "));

async function buildOne(c, P){
  const big = BIG.has(c);
  const dir = path.join(OUT, c); fs.mkdirSync(dir, {recursive:true});
  const files = {};
  if(!survey) files.outline = shape(writeTmp(c + "-outline", [{type:"Feature", properties:{c}, geometry:outline[c]}]), dir + "/outline.geojson", {interval:big ? 300 : 150, extra:["-filter-islands", "min-area=" + (big ? "5km2" : "0.5km2"), "remove-empty"]});
  const bb = bboxOf([{geometry:outline[c]}]).map((v, i) => +(v + (i < 2 ? -0.05 : 0.05)).toFixed(3));

  // protected and conserved areas (national database, all governments)
  if(c !== "ns"){
    const {feats} = await query(SRC.cpcad, {where:"LOC=" + P.loc + " AND BIOME='T'", fields:"NAME_E,TYPE_E,OWNER_TYPE,PA_OECM_DF,MGMT_E", offset:big ? 0.0001 : 0.00005, page:200});
    const kinds = {};
    const out = feats.map(f => { const a = f.properties, k = cpcadKind(a); kinds[k] = (kinds[k] || 0) + 1;
      return {type:"Feature", properties:{k, t:a.TYPE_E || "", n:a.NAME_E || ""}, geometry:f.geometry}; });
    console.log("  kinds", JSON.stringify(kinds));
    const types = {}; for(const f of feats) types[f.properties.TYPE_E + " / owner " + f.properties.OWNER_TYPE] = (types[f.properties.TYPE_E + " / owner " + f.properties.OWNER_TYPE] || 0) + 1;
    console.log("  types", JSON.stringify(types));
    if(!survey) files.protected = shape(writeTmp(c + "-prot", out), dir + "/protected.geojson", {interval:c === "bc" ? 90 : big ? 45 : 12});
  }

  // First Nations reserves and other Indigenous lands (Canada Lands Survey System)
  if(c !== "ns"){
    const {feats} = await query(SRC.clss, {bbox:bb, offset:0.00005, page:500});
    if(feats[0]) console.log("  clss fields", JSON.stringify(feats[0].properties).slice(0, 400));
    const mine = feats.filter(f => provinceOf(f.geometry) === c);
    const out = mine.map(f => ({type:"Feature", properties:{n:f.properties.adminAreaNameEng || f.properties.ADMINAREANAMEENG || "", t:f.properties.distributionTypeEng || ""}, geometry:f.geometry}));
    console.log("  reserves in province:", out.length);
    if(!survey && out.length) files.reserves = shape(writeTmp(c + "-res", out), dir + "/reserves.geojson", {interval:NORTH.has(c) ? 200 : big ? 25 : 12});
  }

  if(c === "nb"){
    // Crown land (Open Government Licence - New Brunswick)
    const crown = await query(SRC.nbCrown, {offset:0.00003, page:1000});
    const byH = {};
    for(const f of crown.feats){ const h = f.properties.HOLDER; byH[h] = byH[h] || {n:0, ha:0}; byH[h].n++; byH[h].ha += (f.properties.Shape__Area || 0) / 10000; }
    console.log("  holders", JSON.stringify(Object.fromEntries(Object.entries(byH).map(([k, v]) => [k, v.n + " / " + Math.round(v.ha) + " ha"]))));
    if(!survey) files.crown = shape(writeTmp("nb-crown", crown.feats.map(f => ({type:"Feature", properties:{h:f.properties.HOLDER}, geometry:f.geometry}))), dir + "/crown.geojson", {interval:8});
    // Wildlife management zones
    const wmz = await query(SRC.nbWmz, {offset:0.0001});
    if(!survey) files.zones = shape(writeTmp("nb-wmz", wmz.feats.map(f => ({type:"Feature", properties:{z:String(f.properties.WMZ)}, geometry:f.geometry}))), dir + "/zones.geojson", {interval:30, extra:["-dissolve2", "z"]});
    // Wildlife refuges (no hunting)
    const svc = await getJson(SRC.nbRefuge + "?f=json");
    console.log("  refuge layers", JSON.stringify(svc.layers));
    const ref = [];
    for(const L of svc.layers || []){
      const r = await query(SRC.nbRefuge + "/" + L.id, {offset:0.00003});
      const cls = {}; for(const f of r.feats) cls[f.properties.W_CLASS] = (cls[f.properties.W_CLASS] || 0) + 1; console.log("  refuge classes", JSON.stringify(cls));
      for(const f of r.feats){ const a = f.properties; const n = a.NAME || a.Name || a.REFUGE_NAME || a.REFUGENAME || a.NAME_E || "";
        const wma = /WMA/i.test(a.W_CLASS || "");
        ref.push({type:"Feature", properties:{k:wma ? "wma" : "wr", t:wma ? "Wildlife management area" : "Wildlife refuge", n}, geometry:f.geometry}); }
    }
    if(!survey && ref.length) files.refuges = shape(writeTmp("nb-ref", ref), dir + "/refuges.geojson");
  }

  // hunting zones (provincial open licences, see SRC)
  if(ZONES[c]){
    const Z = ZONES[c];
    const r = await query(Z.url, {fields:Z.field, offset:0.0002, page:500});
    const out = r.feats.map(f => { const v = f.properties[Z.field]; return {type:"Feature", properties:{z:String(Z.fix ? Z.fix(v) : v).trim()}, geometry:f.geometry}; });
    console.log("  zones", out.length, out.slice(0, 8).map(f => f.properties.z).join(" "));
    if(!survey) files.zones = shape(writeTmp(c + "-zones", out), dir + "/zones.geojson", {interval:big ? 60 : 30, extra:["-dissolve2", "z"]});
  }

  if(c === "on"){
    // Crown land: Ministry of Natural Resources unpatented land. Adjacent parcels are merged, then split back
    // into separate pieces so the app can test only the pieces near you.
    const crown = await query(SRC.onCrown, {fields:"OBJECTID", offset:0.0001, page:1000});
    if(!survey) files.crown = shape(writeTmp("on-crown", crown.feats.map(f => ({type:"Feature", properties:{}, geometry:f.geometry}))), dir + "/crown.geojson", {interval:25, extra:["-dissolve2", "-explode", "-filter-slivers", "min-area=2000m2"]});
    // Crown game preserves (no hunting)
    const cgp = await query(SRC.onCgp, {fields:"OFFICIAL_NAME", offset:0.00005});
    if(!survey) files.refuges = shape(writeTmp("on-cgp", cgp.feats.map(f => ({type:"Feature", properties:{k:"cgp", t:"Crown game preserve", n:f.properties.OFFICIAL_NAME || ""}, geometry:f.geometry}))), dir + "/refuges.geojson");
  }

  if(!survey){
    for(const k in files) console.log("  " + k + ": " + files[k] + " bytes");
    index.provinces[c] = {n:P.n, built:today, files, credits:credits[c] || ["cpcad", "clss", "statcan"]};
  }
}
if(!survey){
  index.ver = today.replace(/-/g, "") + "a";
  index.canada = fs.statSync(OUT + "/canada.geojson").size;
  fs.writeFileSync(OUT + "/index.json", JSON.stringify(index, null, 1));
  console.log(fs.readFileSync(OUT + "/index.json", "utf8"));
}
