// One-off survey: terms and contents of two public map layers (canoe routes, boat launches). Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async u => { const r = await fetch(u, {headers:UA, signal:AbortSignal.timeout(180000)}); const t = await r.text(); if(!r.ok) throw new Error("HTTP " + r.status); return JSON.parse(t); };
const plain = h => String(h || "").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
for(const [title, url] of [["IRSA_Canoe_Routes", "https://services1.arcgis.com/qpxtVXh93G601MmT/arcgis/rest/services/IRSA_Canoe_Routes/FeatureServer"], ["Nova Scotia Boat Launches", "https://services7.arcgis.com/GM2drW70KjAhts06/arcgis/rest/services/Nova_Scotia_Boat_Launches/FeatureServer"]]){
  try{
    const s = await get("https://www.arcgis.com/sharing/rest/search?f=json&num=5&q=" + encodeURIComponent("title:\"" + title + "\""));
    for(const it of s.results.filter(x => x.url === url)){ console.log("ITEM", title, "| owner", it.owner, "| snippet", plain(it.snippet).slice(0, 200), "| description", plain(it.description).slice(0, 700), "| terms", plain(it.licenseInfo).slice(0, 900), "| credit", it.accessInformation, "| modified", new Date(it.modified).toISOString().slice(0, 10)); }
    const m = await get(url + "?f=json");
    for(const l of m.layers || []){
      const c = await get(url + "/" + l.id + "/query?where=1%3D1&returnCountOnly=true&f=json");
      const d = await get(url + "/" + l.id + "/query?where=1%3D1&outFields=*&returnGeometry=false&resultRecordCount=4&f=json");
      console.log("LAYER", title, l.name, "| rows", c.count, "| sample", JSON.stringify((d.features || []).map(f => f.attributes)).slice(0, 700));
    }
  }catch(e){ console.log("X", title, e.message); }
}
