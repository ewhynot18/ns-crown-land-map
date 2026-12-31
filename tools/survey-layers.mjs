// Temporary: control test for the satellite key check (status codes only).
const APP = "https://ns-crown-land.nscl-f057734a.workers.dev";
const js = await (await fetch(APP + "/app.js")).text();
const key = (js.match(/ESRI_KEY = "([^"]+)"/) || [])[1];
console.log("::add-mask::" + key);
const tile = "https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/11/742/657";
const geo = "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer/";
const get = async (n, u, ref) => { const r = await fetch(u, {headers: ref ? {Referer: ref, Origin: new URL(ref).origin} : {}, signal: AbortSignal.timeout(30000)}); const t = await r.text(); const type = r.headers.get("content-type") || "";
  console.log(n, "->", r.status, type.split(";")[0], type.startsWith("image") ? t.length + " chars" : (t.match(/"code":\s*\d+[^}]{0,80}/) || [/"candidates"|"locations"|"address"/.exec(t)?.[0] || t.slice(0, 80)])[0].replaceAll(key, "KEY")); };
for(const [n, ref] of [["another website", "https://example.org/"], ["no referrer", ""]]){
  await get("tile, no key, " + n, tile, ref);
  await get("tile, made-up key, " + n, tile + "?token=AAPTnotARealKey000", ref);
  await get("tile, app key, " + n, tile + "?token=" + key, ref);
  await get("find address, no key, " + n, geo + "findAddressCandidates?f=json&singleLine=Halifax", ref);
  await get("find address, app key, " + n, geo + "findAddressCandidates?f=json&singleLine=Halifax&token=" + key, ref);
  await get("reverse address, no key, " + n, geo + "reverseGeocode?f=json&location=-63.57,44.65", ref);
  await get("reverse address, app key, " + n, geo + "reverseGeocode?f=json&location=-63.57,44.65&token=" + key, ref);
}
