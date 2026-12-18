// Temporary: prints the cache headers Esri sends for the satellite tiles the app uses.
const src = await (await import("node:fs/promises")).readFile(new URL("../app.js", import.meta.url), "utf8");
const KEY = src.match(/const ESRI_KEY = "([^"]+)"/)[1];
const ref = "https://ns-crown-land.nscl-f057734a.workers.dev/";
const urls = [
  ["imagery", "https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/12/1465/1290?token="],
  ["labels", "https://static-map-tiles-api.arcgis.com/arcgis/rest/services/static-basemap-tiles-service/v1/arcgis/imagery/labels/static/tile/11/732/645?token="],
];
for (const [name, u] of urls) {
  for (let i = 0; i < 2; i++) {
    const r = await fetch(u + KEY, { headers: { Referer: ref, Origin: ref.slice(0, -1) } });
    console.log(`== ${name} try ${i + 1}: ${r.status} ${r.statusText}`);
    for (const h of ["cache-control", "expires", "etag", "last-modified", "age", "date", "vary", "content-type", "x-cache", "x-amz-cf-pop", "cf-cache-status"])
      if (r.headers.get(h)) console.log(`${h}: ${r.headers.get(h)}`);
    await r.arrayBuffer();
  }
}
