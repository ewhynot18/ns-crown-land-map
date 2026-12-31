// Temporary: third control test for the satellite key check (status codes only).
import { createHash } from "node:crypto";
const APP = "https://ns-crown-land.nscl-f057734a.workers.dev";
const js = await (await fetch(APP + "/app.js")).text();
const key = (js.match(/ESRI_KEY = "([^"]+)"/) || [])[1];
console.log("::add-mask::" + key);
const at = (lat, lng, z) => { const n = 2 ** z, r = lat * Math.PI / 180; return z + "/" + Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n) + "/" + Math.floor((lng + 180) / 360 * n); };
const get = async (n, u, ref) => { const r = await fetch(u, {headers: ref ? {Referer: ref, Origin: new URL(ref).origin} : {}, signal: AbortSignal.timeout(30000)}); const b = Buffer.from(await r.arrayBuffer()); const type = r.headers.get("content-type") || "";
  console.log(n, "->", r.status, type.split(";")[0], r.headers.get("x-cache") || "-", type.startsWith("image") ? b.length + " bytes " + createHash("md5").update(b).digest("hex").slice(0, 6) : (b.toString().match(/"code":\s*\d+[^}]{0,60}/) || [b.toString().slice(0, 80)])[0].replaceAll(key, "KEY")); };
const base = "https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/";
for(let i = 0; i < 3; i++){
  const t = base + at(44.6 + Math.random() * 0.6, -64.2 + Math.random() * 0.9, 17);
  console.log("tile", i + 1);
  await get("  made-up key, another website", t + "?token=AAPTnotARealKey" + i, "https://example.org/");
  await get("  app key, another website", t + "?token=" + key, "https://example.org/");
  await get("  app key, app's address", t + "?token=" + key, APP + "/");
}
