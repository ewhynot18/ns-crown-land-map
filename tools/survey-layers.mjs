// One-off survey: what open paddling data there is (portages, launches, canoe routes). Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async (u, opt) => { const r = await fetch(u, Object.assign({headers:UA, signal:AbortSignal.timeout(180000)}, opt)); const t = await r.text(); if(!r.ok) throw new Error("HTTP " + r.status + " " + t.slice(0, 150)); return JSON.parse(t); };
const step = async (name, fn) => { try{ await fn(); }catch(e){ console.log("X", name, "failed:", e.message.slice(0, 250)); } };
const words = ["portage", "canoe", "boat launch", "water access", "paddling", "trail", "campsite", "recreation"];
await step("NS catalogue", async () => {
  const seen = new Set();
  for(const q of words){
    const d = await get("https://data.novascotia.ca/api/catalog/v1?domains=data.novascotia.ca&search_context=data.novascotia.ca&limit=15&q=" + encodeURIComponent(q));
    for(const r of d.results){ const id = r.resource.id; if(seen.has(id)) continue; seen.add(id); console.log("NSCAT", q, "|", id, "|", r.resource.type, "|", r.resource.name); }
  }
});
for(const q of ["roads trails", "water features"]) await step("NS " + q, async () => {
  const d = await get("https://data.novascotia.ca/api/catalog/v1?domains=data.novascotia.ca&search_context=data.novascotia.ca&limit=20&q=" + encodeURIComponent("Nova Scotia Topographic DataBase " + q));
  for(const r of d.results){ const id = r.resource.id; if(!/Topographic/i.test(r.resource.name) || !/(road|trail|water)/i.test(r.resource.name)) continue;
    await step(id, async () => {
      const rows = await get("https://data.novascotia.ca/resource/" + id + ".json?$select=feat_code,feat_desc,count(*)&$group=feat_code,feat_desc&$limit=500");
      console.log("TOPO", id, r.resource.name, "|", rows.filter(x => /portage|canoe|launch|ramp|slip|trail|track|dam|rapid|fall|camp/i.test(x.feat_desc || "")).map(x => x.feat_code + " " + x.feat_desc + " x" + x.count).join("; "));
    });
  }
});
await step("HRM", async () => {
  for(const q of ["boat launch", "water access", "canoe", "recreation features", "portage"]){
    const d = await get("https://data-hrm.hub.arcgis.com/api/search/v1/collections/all/items?limit=10&q=" + encodeURIComponent(q));
    for(const f of d.features || []) console.log("HRM", q, "|", f.properties.title, "|", f.properties.type, "|", f.properties.url || "");
  }
});
await step("open.canada", async () => {
  for(const q of ["portage canoe", "canoe route", "boat launch Nova Scotia", "Kejimkujik", "paddling"]){
    const d = await get("https://open.canada.ca/data/api/3/action/package_search?rows=8&q=" + encodeURIComponent(q));
    for(const p of d.result.results) console.log("OC", q, "|", p.id, "|", p.title, "|", p.license_id, "|", p.organization?.name);
  }
});
await step("Parks Canada trails", async () => {
  const p = await get("https://open.canada.ca/data/api/3/action/package_show?id=64a90e8d-5bc0-4027-8645-b5881b4068d4");
  const urls = p.result.resources.map(r => r.format + " " + r.url); console.log("PC resources", urls.join(" , ").slice(0, 900));
  const gj = p.result.resources.find(r => /geojson/i.test(r.format));
  if(!gj) return;
  const d = await get(gj.url);
  const keji = d.features.filter(f => JSON.stringify(f.properties).match(/kejimkujik/i));
  console.log("PC trails total", d.features.length, "Keji", keji.length, "fields", JSON.stringify(keji[0]?.properties || d.features[0].properties).slice(0, 900));
  console.log("PC Keji portage/canoe", keji.filter(f => /portage|canoe|paddl/i.test(JSON.stringify(f.properties))).length, keji.filter(f => /portage|canoe|paddl/i.test(JSON.stringify(f.properties))).slice(0, 5).map(f => JSON.stringify(f.properties).slice(0, 300)).join(" || "));
});
await step("OSM", async () => {
  const q = `[out:json][timeout:170];area["ISO3166-2"="CA-NS"]->.a;(rel(area.a)["route"="canoe"];);out count;(way(area.a)["portage"="yes"];way(area.a)["portage:canoe"];way(area.a)["canoe"="portage"];);out count;(nwr(area.a)["canoe"="put_in"];nwr(area.a)["whitewater"="put_in"];nwr(area.a)["whitewater"="put_in;egress"];);out count;(nwr(area.a)["leisure"="slipway"];);out count;(nwr(area.a)["tourism"="camp_site"]["backcountry"="yes"];nwr(area.a)["canoe"="yes"]["tourism"="camp_site"];);out count;(way(area.a)["waterway"]["canoe"~"yes|designated"];);out count;`;
  let d;
  for(const h of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]){ try{ d = await get(h, {method:"POST", body:new URLSearchParams({data:q})}); break; }catch(e){ console.log("X", h, e.message.slice(0, 150)); } }
  console.log("OSM counts [canoe routes, portage ways, put-ins, slipways, backcountry campsites, canoe-tagged waterways]", d.elements.filter(e => e.type === "count").map(e => e.tags.total).join(", "));
});
