// One-off survey: why three provincial parks are only partly covered by the Province's open delimiter layer. Reads only.
import fs from "node:fs";
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async u => JSON.parse(await (await fetch(u, {headers:UA, signal:AbortSignal.timeout(300000)})).text());
const d = await get("https://data.novascotia.ca/api/geospatial/k3u4-5mnw?method=export&format=GeoJSON");
const app = JSON.parse(fs.readFileSync("protected.geojson", "utf8")).features;
const K = 111320, KX = K * Math.cos(45 * Math.PI / 180);
const dist = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * K);
const lines = f => f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry.coordinates];
const bb = pts => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [999, 999, -999, -999]);
const area = r => { let a = 0; for(let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(a / 2) * K * KX / 10000; };
const outer = g => g.type === "Polygon" ? [g.coordinates[0]] : g.coordinates.map(p => p[0]);
for(const who of ["Fancy Lake", "deGarthe", "Valleyview"]){
  const mine = app.filter(f => f.properties.t === "Provincial park" && f.properties.n.includes(who));
  console.log("=== APP", who, mine.length, "features", JSON.stringify(mine.map(f => ({n:f.properties.n, rings:outer(f.geometry).length, ha:outer(f.geometry).map(r => +area(r).toFixed(2)), bb:bb(outer(f.geometry).flat()).map(v => +v.toFixed(4))}))));
  const b = bb(mine.flatMap(f => outer(f.geometry).flat()));
  for(const f of d.features){
    const ls = lines(f), c = bb(ls.flat());
    if(c[2] < b[0] - 0.002 || c[0] > b[2] + 0.002 || c[3] < b[1] - 0.002 || c[1] > b[3] + 0.002) continue;
    const p = f.properties;
    if((c[2] - c[0]) > 0.3) continue;
    console.log(" OPEN", p.feat_code, "|", p.name, "| segments", ls.length, "| points", ls.flat().length, "| bb", JSON.stringify(c.map(v => +v.toFixed(4))));
    ls.forEach((l, i) => console.log("    seg", i, l.length, "pts, end gap m", Math.round(dist(l[0], l[l.length - 1])), "from", JSON.stringify(l[0].map(v => +v.toFixed(5))), "to", JSON.stringify(l[l.length - 1].map(v => +v.toFixed(5))), "ha if closed", area(l).toFixed(2)));
  }
}
