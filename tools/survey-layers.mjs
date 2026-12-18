// Prints what candidate open map layers hold (fields, counts, sample values), so the build can be pointed at them.
// Runs in GitHub Actions (survey-layers.yml). Reads only.
const urls = process.argv.slice(2);
const get = async u => { const r = await fetch(u, {headers:{"User-Agent":"ns-hunting-app data survey (GitHub Actions)"}, signal:AbortSignal.timeout(90000)}); const t = await r.text(); try{ return JSON.parse(t); }catch(e){ return {status:r.status, text:t.slice(0, 300)}; } };
for(const u of urls){
  console.log("\n### " + u);
  try{
    if(/\.pdf$/i.test(u)){
      const r = await fetch(u, {headers:{"User-Agent":"ns-hunting-app data survey (GitHub Actions)"}}); const b = Buffer.from(await r.arrayBuffer());
      const fs = await import("node:fs"), {execFileSync} = await import("node:child_process");
      fs.writeFileSync("/tmp/s.pdf", b); console.log(execFileSync("pdftotext", ["-layout", "/tmp/s.pdf", "-"]).toString().slice(0, 6000)); continue; }
    if(/sharing\/rest\/content\/items/.test(u)){ const j = await get(u); console.log(JSON.stringify({title:j.title, url:j.url, type:j.type, licenseInfo:(j.licenseInfo || "").slice(0, 400), accessInformation:j.accessInformation})); continue; }
    const info = await get(u + "?f=json");
    if(info.services || info.folders){ console.log("folders", JSON.stringify(info.folders || []), "services", JSON.stringify((info.services || []).map(x => x.name + ":" + x.type))); continue; }
    if(info.layers){ console.log("layers", JSON.stringify(info.layers.map(l => [l.id, l.name]))); continue; }
    console.log("name", info.name, "| geom", info.geometryType, "| max", info.maxRecordCount, "| copyright", info.copyrightText);
    console.log("fields", (info.fields || []).map(f => f.name).join(","));
    const c = await get(u + "/query?where=1%3D1&returnCountOnly=true&f=json"); console.log("count", JSON.stringify(c));
    const s = await get(u + "/query?where=1%3D1&outFields=*&returnGeometry=false&resultRecordCount=4&f=json");
    for(const f of (s.features || []).slice(0, 4)) console.log("  ", JSON.stringify(f.attributes).slice(0, 400));
  }catch(e){ console.log("ERR", e.message); }
}
