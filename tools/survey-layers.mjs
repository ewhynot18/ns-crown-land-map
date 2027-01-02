// One-off survey: what the Halifax boat and recreation layers and the NRCan canoeing record hold. Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async u => { const r = await fetch(u, {headers:UA, signal:AbortSignal.timeout(180000)}); const t = await r.text(); if(!r.ok) throw new Error("HTTP " + r.status); return JSON.parse(t); };
const step = async (name, fn) => { try{ await fn(); }catch(e){ console.log("X", name, "failed:", e.message.slice(0, 250)); } };
const S = "https://services2.arcgis.com/11XBiaBYA9Ep0yNJ/arcgis/rest/services/";
for(const n of ["Boat_Facilities", "Outdoor_Recreation_Polygons", "Outdoor_Recreation_Polygon_Uses", "HRM_Park_Recreation_Features_2"]) await step(n, async () => {
  const m = await get(S + n + "/FeatureServer?f=json");
  for(const l of [...(m.layers || []), ...(m.tables || [])]){
    const info = await get(S + n + "/FeatureServer/" + l.id + "?f=json");
    const c = await get(S + n + "/FeatureServer/" + l.id + "/query?where=1%3D1&returnCountOnly=true&f=json");
    console.log("HRM", n, l.id, l.name, "| rows", c.count, "| licence", String(info.copyrightText || m.copyrightText || "").slice(0, 120), "| fields", info.fields.map(f => f.name).join(","));
    for(const f of info.fields.filter(f => /type|use|class|feat|cat|mun/i.test(f.name) && /String|Integer/.test(f.type)).slice(0, 5)){
      const d = await get(S + n + "/FeatureServer/" + l.id + "/query?where=1%3D1&outFields=" + f.name + "&returnDistinctValues=true&returnGeometry=false&f=json");
      const dom = f.domain?.codedValues;
      console.log("HRM   ", f.name, (d.features || []).map(x => { const v = x.attributes[f.name]; return dom ? (dom.find(c => c.code === v)?.name || v) : v; }).filter(v => v != null).join("; ").slice(0, 600));
    }
  }
});
await step("NRCan canoeing", async () => {
  const p = (await get("https://open.canada.ca/data/api/3/action/package_show?id=39f5144b-87d1-5a5a-945d-a84e7b89b931")).result;
  console.log("NRCAN", p.title, "|", p.date_published, "|", String(p.notes_translated?.en || p.notes).slice(0, 500), "|", p.resources.map(r => r.format + " " + r.url).join(" , ").slice(0, 500));
});
await step("HRM licence", async () => {
  const d = await get("https://www.arcgis.com/sharing/rest/search?f=json&num=5&q=" + encodeURIComponent("title:\"Boat Facilities\" AND orgid:11XBiaBYA9Ep0yNJ"));
  for(const it of d.results) console.log("HRMLIC", it.title, "|", String(it.licenseInfo || "").replace(/<[^>]+>/g, " ").slice(0, 400));
});
