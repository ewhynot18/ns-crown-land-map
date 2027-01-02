// One-off survey: the Halifax licence text and boat layer, and public map layers about paddling in Nova Scotia. Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async u => { const r = await fetch(u, {headers:UA, signal:AbortSignal.timeout(180000)}); const t = await r.text(); if(!r.ok) throw new Error("HTTP " + r.status); return JSON.parse(t); };
const step = async (name, fn) => { try{ await fn(); }catch(e){ console.log("X", name, "failed:", e.message.slice(0, 250)); } };
const plain = h => String(h || "").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const AG = "https://www.arcgis.com/sharing/rest/";
await step("HRM licence", async () => {
  const d = await get(AG + "search?f=json&num=10&q=" + encodeURIComponent("orgid:11XBiaBYA9Ep0yNJ AND (title:\"licence\" OR title:\"license\")"));
  for(const it of d.results){ console.log("LIC item", it.title, it.type, it.id);
    await step(it.id, async () => { const j = await get(AG + "content/items/" + it.id + "/data?f=json"); const out = []; const walk = o => { if(typeof o === "string"){ if(o.length > 80 && /licen|commercial|copy|publish/i.test(o)) out.push(plain(o)); } else if(o && typeof o === "object") Object.values(o).forEach(walk); }; walk(j); console.log("LICTEXT", out.join(" | ").slice(0, 2600)); });
  }
});
const S = "https://services2.arcgis.com/11XBiaBYA9Ep0yNJ/arcgis/rest/services/Boat_Facilities/FeatureServer/0";
await step("boats", async () => {
  const info = await get(S + "?f=json");
  const dom = f => Object.fromEntries((info.fields.find(x => x.name === f)?.domain?.codedValues || []).map(c => [c.code, c.name]));
  const d = await get(S + "/query?where=1%3D1&outFields=ASSETCODE,ASSETSTAT,OWNER,LOCATION&returnGeometry=false&f=json");
  const tally = {}; for(const f of d.features){ const a = f.attributes, k = (dom("ASSETCODE")[a.ASSETCODE] || a.ASSETCODE) + " / " + (dom("ASSETSTAT")[a.ASSETSTAT] || a.ASSETSTAT); tally[k] = (tally[k] || 0) + 1; }
  console.log("BOAT", JSON.stringify(tally));
});
const T = "(canoe OR portage OR paddling OR \"boat launch\" OR paddle)";
await step("public map layers", async () => {
  const d = await get(AG + "search?f=json&num=60&sortField=numviews&sortOrder=desc&bbox=-66.5,43.3,-59.6,47.1&q=" + encodeURIComponent(T + " AND type:\"Feature Service\" AND (\"Nova Scotia\" OR Lunenburg OR Queens OR Annapolis OR Halifax OR Yarmouth OR Shelburne OR Digby OR Kejimkujik OR Tobeatic OR Cumberland OR Colchester OR Pictou OR Antigonish OR Guysborough OR \"Cape Breton\" OR Hants OR Kings)"));
  console.log("AGO total", d.total);
  for(const it of d.results) console.log("AGO", it.title, "| by", it.owner, "| views", it.numViews, "| licence", plain(it.licenseInfo).slice(0, 160), "| ", it.url);
});
