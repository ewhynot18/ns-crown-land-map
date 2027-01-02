// One-off survey: what OpenStreetMap and the Province hold for trails, canoe routes and portages in Nova Scotia. Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async (u, opt) => { const r = await fetch(u, Object.assign({headers:UA, signal:AbortSignal.timeout(600000)}, opt)); const t = await r.text(); if(!r.ok) throw new Error("HTTP " + r.status + " " + t.slice(0, 150)); return JSON.parse(t); };
const step = async (name, fn) => { try{ await fn(); }catch(e){ console.log("X", name, "failed:", e.message.slice(0, 250)); } };
const hosts = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
async function over(q){ let last; for(let t = 0; t < 6; t++){ try{ return await get(hosts[t % hosts.length], {method:"POST", body:new URLSearchParams({data:"[out:json][timeout:600][maxsize:1073741824];area[\"ISO3166-2\"=\"CA-NS\"]->.a;" + q})}); }catch(e){ last = e; console.log("retry", e.message.slice(0, 100)); await new Promise(r => setTimeout(r, 20000)); } } throw last; }
const km = g => { let s = 0; for(let i = 1; i < g.length; i++) s += Math.hypot((g[i].lon - g[i-1].lon) * 78700, (g[i].lat - g[i-1].lat) * 111320); return s / 1000; };
await step("paths", async () => {
  const d = await over(`(way(area.a)["highway"~"^(path|footway|bridleway|steps|cycleway)$"];);out tags geom;`);
  const t = {}; let named = 0, nkm = 0, pts = 0, side = 0, akm = 0;
  for(const w of d.elements){ const g = w.tags; if(/sidewalk|crossing/.test(g.footway || "") || /sidewalk|crossing/.test(g.cycleway || "")){ side++; continue; } t[g.highway] = (t[g.highway] || 0) + 1; pts += w.geometry.length; akm += km(w.geometry); if(g.name){ named++; nkm += km(w.geometry); } }
  console.log("OSM paths", JSON.stringify(t), "| sidewalks left out", side, "| km", Math.round(akm), "| named ways", named, "km", Math.round(nkm), "| vertices", pts);
});
await step("tracks", async () => { const d = await over(`(way(area.a)["highway"="track"];);out count;way(area.a)["highway"="track"]["name"];out count;`); console.log("OSM tracks, named tracks", d.elements.map(e => e.tags.total).join(", ")); });
await step("hiking routes", async () => {
  const d = await over(`(rel(area.a)["route"~"^(hiking|foot)$"];);out body;way(r);out tags geom;`);
  const rels = d.elements.filter(e => e.type === "relation"), ways = new Map(d.elements.filter(e => e.type === "way").map(w => [w.id, w]));
  console.log("OSM hiking route relations", rels.length, "| member ways", ways.size, "| km", Math.round([...ways.values()].reduce((s, w) => s + km(w.geometry || []), 0)), "|", rels.map(r => r.tags.name).filter(Boolean).slice(0, 60).join("; "));
});
await step("canoe", async () => {
  const d = await over(`(rel(area.a)["route"~"^(canoe|portage)$"];way(area.a)["route"~"^(canoe|portage)$"];);out tags;(way(area.a)["canoe"="portage"];way(area.a)["portage"="yes"];way(area.a)["portage:canoe"];way(area.a)["highway"]["canoe"~"yes|designated|portage"];);out tags geom;(way(area.a)["waterway"]["canoe"~"yes|designated"];);out tags geom;(nwr(area.a)["canoe"~"^put_in"];nwr(area.a)["whitewater"~"put_in"];);out tags center;`);
  const rels = d.elements.filter(e => (e.tags.route === "canoe" || e.tags.route === "portage"));
  console.log("OSM canoe/portage routes", rels.length, rels.map(e => e.type + " " + (e.tags.name || "")).join("; "));
  const port = d.elements.filter(e => e.type === "way" && e.tags.highway), water = d.elements.filter(e => e.type === "way" && e.tags.waterway);
  console.log("OSM portage ways", port.length, "km", port.reduce((s, w) => s + km(w.geometry || []), 0).toFixed(1), "| waterways tagged for canoeing", water.length, "km", Math.round(water.reduce((s, w) => s + km(w.geometry || []), 0)), "|", [...new Set(water.map(w => w.tags.name).filter(Boolean))].join("; ").slice(0, 900), "| put-ins", d.elements.filter(e => /put_in/.test((e.tags.canoe || "") + (e.tags.whitewater || ""))).length);
});
await step("slipways", async () => { const d = await over(`(nwr(area.a)["leisure"="slipway"];);out tags center;`); const a = {}; for(const e of d.elements) a[e.tags.access || "(none)"] = (a[e.tags.access || "(none)"] || 0) + 1; console.log("OSM slipways", d.elements.length, JSON.stringify(a)); });
await step("NSTDB trails", async () => {
  for(const id of ["a6gf-w68e", "62ap-bhwk"]){
    const m = await get("https://data.novascotia.ca/api/views/" + id + ".json");
    const cols = m.columns.map(c => c.fieldName); console.log("NSTDB", id, m.name, "| columns", cols.join(","), "| licence", m.licenseId);
    const code = cols.find(c => /feat_code|featcode/i.test(c)), desc = cols.find(c => /feat_desc|featdesc/i.test(c));
    if(!code) continue;
    const rows = await get("https://data.novascotia.ca/resource/" + id + ".json?$select=" + code + "," + desc + ",count(*)&$group=" + code + "," + desc + "&$where=" + encodeURIComponent(code + " like 'RRRDTR%'"));
    console.log("NSTDB trail codes", JSON.stringify(rows).slice(0, 900));
  }
});
