// One-off survey: exact text of the NR&R data licences, and what open datasets hold for parks and sanctuaries. Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async u => { const r = await fetch(u, {headers:UA, signal:AbortSignal.timeout(120000)}); return {status:r.status, text:await r.text()}; };
const text = h => h.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "").replace(/<\/(p|h\d|li|div|tr)>|<br\s*\/?>/gi, "\n")
  .replace(/<li[^>]*>/gi, "- ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'")
  .replace(/[ \t]+/g, " ").split("\n").map(s => s.trim()).filter(Boolean).join("\n");
for(const u of ["https://novascotia.ca/natr/meb/download/licence.asp"]){
  try{ const r = await get(u); console.log("### " + u + " " + r.status + "\nBEGIN-PAGE\n" + text(r.text) + "\nEND-PAGE"); }catch(e){ console.log("ERR", u, e.message); }
}
for(const id of ["ty4r-gcnk"]){
  try{
    const m = JSON.parse((await get("https://data.novascotia.ca/api/views/" + id + ".json")).text);
    console.log("### " + id, m.name, "| licence:", m.license && m.license.name, "| columns:", (m.columns || []).map(c => c.fieldName).join(","));
    const s = JSON.parse((await get("https://data.novascotia.ca/resource/" + id + ".json?$limit=3")).text);
    for(const f of s) console.log("  row", JSON.stringify(f, (k, v) => k === "the_geom" ? undefined : v).slice(0, 600));
    const cols = (m.columns || []).map(c => c.fieldName).filter(c => /desc|feat|code|type|name/i.test(c));
    for(const c of cols){
      const g = JSON.parse((await get("https://data.novascotia.ca/resource/" + id + ".json?$select=" + c + ",count(*)&$group=" + c + "&$limit=80&$order=count%20desc")).text);
      console.log("  by", c, JSON.stringify(g).slice(0, 4000));
    }
  }catch(e){ console.log("ERR", id, e.message); }
}
try{
  const L = "https://maps-cartes.ec.gc.ca/arcgis/rest/services/CWS_SCF/CPCAD/MapServer/0";
  const info = JSON.parse((await get(L + "?f=json")).text);
  console.log("### CPCAD fields", (info.fields || []).map(f => f.name).join(","));
  const q = "/query?where=1%3D1&geometry=-66.5,43.3,-59.6,47.1&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&returnGeometry=false&outFields=NAME_E,TYPE_E&resultRecordCount=2000&f=json";
  const j = JSON.parse((await get(L + q)).text);
  const by = {};
  for(const f of j.features || []){ const a = f.attributes; (by[a.TYPE_E] ||= []).push(a.NAME_E); }
  for(const k in by) console.log("  ", k, by[k].length, JSON.stringify(by[k].slice(0, 30)).slice(0, 900));
  if(j.error) console.log(JSON.stringify(j.error));
}catch(e){ console.log("ERR cpcad", e.message); }
