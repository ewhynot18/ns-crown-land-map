// Temporary: second control test for the satellite key check (status codes only).
const APP = "https://ns-crown-land.nscl-f057734a.workers.dev";
const js = await (await fetch(APP + "/app.js")).text();
const key = (js.match(/ESRI_KEY = "([^"]+)"/) || [])[1];
console.log("::add-mask::" + key);
const geo = "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&singleLine=Halifax&token=";
const get = async (n, u, ref) => { const r = await fetch(u, {headers: ref ? {Referer: ref, Origin: new URL(ref).origin} : {}, signal: AbortSignal.timeout(30000)}); const t = await r.text(); const type = r.headers.get("content-type") || "";
  console.log(n, "->", r.status, type.split(";")[0], "cache:", r.headers.get("x-cache") || "-", type.startsWith("image") ? "picture " + t.length : ((t.match(/"code":\s*\d+[^}]{0,60}/) || [null])[0] || (t.includes('"candidates"') ? "ADDRESS RESULTS" : t.slice(0, 80))).replaceAll(key, "KEY")); };
await get("address search, app key, app's address", geo + key, APP + "/");
await get("address search, made-up key, app's address", geo + "AAPTnotARealKey000", APP + "/");
const tile = () => "https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/17/" + (46000 + Math.floor(Math.random() * 900)) + "/" + (43000 + Math.floor(Math.random() * 900));
for(let i = 0; i < 2; i++){
  await get("rarely viewed tile, app key, another website", tile() + "?token=" + key, "https://example.org/");
  await get("rarely viewed tile, made-up key, another website", tile() + "?token=AAPTnotARealKey000", "https://example.org/");
  await get("rarely viewed tile, app key, app's address", tile() + "?token=" + key, APP + "/");
}
