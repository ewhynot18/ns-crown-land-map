// One-off survey: do openly licensed datasets hold the NS parks, wildlife areas and sanctuaries? Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async u => JSON.parse(await (await fetch(u, {headers:UA, signal:AbortSignal.timeout(180000)})).text());
const D = "https://data.novascotia.ca/";
// every feature description in the Province's open topographic delimiter layers
for(const id of ["k3u4-5mnw", "2m7k-63fu", "ticv-5du5", "mfrg-75pd"]){
  try{
    const m = await get(D + "api/views/" + id + ".json");
    const cols = (m.columns || []).map(c => c.fieldName);
    console.log("DATASET", id, m.name, "| licence:", m.license && m.license.name, "| attribution:", m.attribution, "| columns:", cols.join(","));
    for(const c of cols.filter(c => /^(feat_desc|feat_code|protect1|protection|type)$/i.test(c))){
      const g = await get(D + "resource/" + id + ".json?$select=" + c + ",count(*)&$group=" + c + "&$limit=300");
      console.log("GROUP", id, c, JSON.stringify(g.map(r => [r[c], +r.count])));
    }
    const names = cols.filter(c => /name/i.test(c));
    for(const n of names){
      const g = await get(D + "resource/" + id + ".json?$select=" + n + "&$where=" + encodeURIComponent("upper(" + n + ") like '%SANCT%' OR upper(" + n + ") like '%WILDLIFE%' OR upper(" + n + ") like '%PARK%'") + "&$group=" + n + "&$limit=300");
      console.log("NAMES", id, n, g.length, JSON.stringify(g.map(r => r[n])).slice(0, 2500));
    }
  }catch(e){ console.log("ERR", id, e.message); }
}
// the open catalogue, by word
for(const q of ["game sanctuary", "designated area", "delimiter", "wildlife area boundary", "park boundary", "natural resources administrative boundaries", "Provincial Landscape Viewer"]){
  try{ const c = await get(D + "api/catalog/v1?domains=data.novascotia.ca&search_context=data.novascotia.ca&limit=10&q=" + encodeURIComponent(q));
    console.log("CATALOG", q, JSON.stringify((c.results || []).map(r => [r.resource.id, r.resource.name]))); }catch(e){ console.log("ERR catalog", q, e.message); }
}
// GeoNOVA and NR&R map services: any layer for parks, sanctuaries or wildlife areas, with the licence it states
for(const root of ["https://nsgiwa.novascotia.ca/arcgis/rest/services", "https://nsgiwa2.novascotia.ca/arcgis/rest/services", "https://fletcher.novascotia.ca/arcgis/rest/services"]){
  try{
    const top = await get(root + "?f=json");
    const services = [...(top.services || [])];
    for(const f of top.folders || []){ try{ services.push(...((await get(root + "/" + f + "?f=json")).services || [])); }catch(e){ console.log("ERR folder", f, e.message); } }
    console.log("ROOT", root, services.length, "services");
    for(const s of services.filter(s => s.type === "MapServer")){
      try{
        const i = await get(root + "/" + s.name + "/MapServer?f=json");
        const hit = (i.layers || []).filter(l => /sanctuar|wildlife (management|park|area)|provincial park/i.test(l.name));
        if(hit.length) console.log("SERVICE", root.split("//")[1].split(".")[0], s.name, "| copyright:", JSON.stringify((i.copyrightText || "").slice(0, 300)), "| layers:", JSON.stringify(hit.map(l => [l.id, l.name])));
      }catch(e){}
    }
  }catch(e){ console.log("ERR root", root, e.message); }
}
