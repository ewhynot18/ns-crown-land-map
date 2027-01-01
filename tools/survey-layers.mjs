// One-off survey: exact text of the NR&R data licences, and what open datasets hold for parks and sanctuaries. Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async u => JSON.parse(await (await fetch(u, {headers:UA, signal:AbortSignal.timeout(120000)})).text());
const N = "https://novarocmaps.novascotia.ca/arcgis/rest/services/NovaRoc/MapServer/";
for(const id of [23, 43, 44, 46, 56]){
  try{ const i = await get(N + id + "?f=json"); console.log("NOVAROC", id, i.name, "| copyright:", JSON.stringify(i.copyrightText || ""), "| description:", JSON.stringify(i.description || "").slice(0, 600)); }catch(e){ console.log("ERR novaroc", id, e.message); }
}
for(const q of ["sanctuary", "wildlife management area", "provincial park", "gold district", "restricted land use"]){
  try{ const c = await get("https://data.novascotia.ca/api/catalog/v1?domains=data.novascotia.ca&search_context=data.novascotia.ca&limit=8&q=" + encodeURIComponent(q));
    console.log("CATALOG", q, JSON.stringify((c.results || []).map(r => [r.resource.id, r.resource.name]))); }catch(e){ console.log("ERR catalog", q, e.message); }
}
try{
  const L = "https://maps-cartes.ec.gc.ca/arcgis/rest/services/CWS_SCF/CPCAD/MapServer/0/query?";
  const feats = [];
  for(let off = 0; off < 20000; off += 1000){
    const p = new URLSearchParams({where:"1=1", geometry:"-66.5,43.3,-59.6,47.1", geometryType:"esriGeometryEnvelope", inSR:"4326", spatialRel:"esriSpatialRelIntersects",
      returnGeometry:"false", outFields:"NAME_E,TYPE_E,OBJECTID", orderByFields:"OBJECTID", resultOffset:String(off), resultRecordCount:"1000", f:"json"});
    const j = await get(L + p);
    feats.push(...(j.features || []).map(f => f.attributes));
    if(!j.exceededTransferLimit && (j.features || []).length < 1000) break;
  }
  console.log("CPCAD total", feats.length);
  const fs = await import("node:fs");
  const app = JSON.parse(fs.readFileSync("protected.geojson", "utf8")).features.map(f => f.properties);
  const norm = s => String(s || "").toLowerCase().replace(/\b(provincial|park|reserve|wildlife|management|area|game|sanctuary|migratory|bird|national)\b/g, "").replace(/[^a-z0-9]+/g, "");
  const names = new Set(feats.map(f => norm(f.NAME_E)));
  for(const t of ["Provincial park", "Wildlife management area", "Game sanctuary", "Migratory bird sanctuary"]){
    const mine = [...new Set(app.filter(p => p.t === t).map(p => p.n))];
    const miss = mine.filter(n => !names.has(norm(n)));
    console.log("MATCH", t, "app names:", mine.length, "found in CPCAD:", mine.length - miss.length, "missing:", JSON.stringify(miss));
  }
  const types = {}; for(const f of feats) if(/park|wildlife|sanctuary|bird/i.test(f.TYPE_E)) types[f.TYPE_E] = (types[f.TYPE_E] || 0) + 1;
  console.log("TYPES", JSON.stringify(types));
}catch(e){ console.log("ERR cpcad", e.message); }
