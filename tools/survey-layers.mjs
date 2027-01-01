// One-off survey: how much of the app's park / wildlife / sanctuary shapes the Province's open delimiter layer covers. Reads only.
import fs from "node:fs";
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async u => JSON.parse(await (await fetch(u, {headers:UA, signal:AbortSignal.timeout(300000)})).text());
const d = await get("https://data.novascotia.ca/api/geospatial/k3u4-5mnw?method=export&format=GeoJSON");
const gt = {}; for(const f of d.features) gt[f.geometry?.type] = (gt[f.geometry?.type] || 0) + 1;
console.log("OPEN features", d.features.length, JSON.stringify(gt), "props", JSON.stringify(Object.keys(d.features[0].properties)));
// the layer holds boundary lines: join the pieces of each one end to end into closed rings
let openEnds = 0;
const rings = lines => { const segs = lines.map(l => l.slice()), out = [], near = (a, b) => Math.abs(a[0] - b[0]) < 2e-5 && Math.abs(a[1] - b[1]) < 2e-5;
  while(segs.length){ let r = segs.pop(), grew = true;
    while(grew && !near(r[0], r[r.length - 1])){ grew = false;
      for(let i = 0; i < segs.length; i++){ const s = segs[i], end = r[r.length - 1];
        if(near(end, s[0])) r = r.concat(s.slice(1)); else if(near(end, s[s.length - 1])) r = r.concat(s.slice().reverse().slice(1));
        else if(near(r[0], s[s.length - 1])) r = s.slice(0, -1).concat(r); else if(near(r[0], s[0])) r = s.slice().reverse().slice(0, -1).concat(r); else continue;
        segs.splice(i, 1); grew = true; break; } }
    if(!near(r[0], r[r.length - 1])) openEnds++;
    if(r.length > 3) out.push(r); }
  return out; };
const polys = g => !g ? [] : g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : g.type === "MultiLineString" ? rings(g.coordinates).map(r => [r]) : g.type === "LineString" ? rings([g.coordinates]).map(r => [r]) : [];
const bbox = ps => { const b = [999, 999, -999, -999]; for(const p of ps) for(const [x, y] of p[0]){ b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };
const inRing = (x, y, r) => { let c = false; for(let i = 0, j = r.length - 1; i < r.length; j = i++){ const [xi, yi] = r[i], [xj, yj] = r[j]; if((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const inside = (x, y, a) => x >= a.bb[0] && x <= a.bb[2] && y >= a.bb[1] && y <= a.bb[3] && a.ps.flat().filter(r => inRing(x, y, r)).length % 2 === 1;
const open = d.features.map(f => ({code:f.properties.feat_code, name:String(f.properties.name || ""), ps:polys(f.geometry)})).filter(a => a.ps.length && ["DLPA50", "DLGM50", "DLPKPR50", "DLPKNA50"].includes(a.code));
for(const a of open) a.bb = bbox(a.ps);
console.log("RINGS open-ended", openEnds, "features kept", open.length);
const app = JSON.parse(fs.readFileSync("protected.geojson", "utf8")).features;
const norm = s => String(s || "").toLowerCase().replace(/\b(provincial|park|reserve|wildlife|management|area|game|sanctuary|migratory|bird|national)\b/g, "").replace(/antigonsih/g, "antigonish").replace(/brother[s]?|the /g, "brother").replace(/[^a-z0-9]+/g, "");
const names = new Set(open.map(a => norm(a.name)));
for(const t of ["Provincial park", "Wildlife management area", "Game sanctuary", "Migratory bird sanctuary"]){
  const mine = app.filter(f => f.properties.t === t);
  const uniq = [...new Set(mine.map(f => f.properties.n))];
  const miss = uniq.filter(n => !names.has(norm(n)));
  let total = 0, cov = 0, shapes = 0, good = 0; const poor = [];
  for(const f of mine){
    const a = {ps:polys(f.geometry)}; a.bb = bbox(a.ps);
    const near = open.filter(o => !(o.bb[2] < a.bb[0] || o.bb[0] > a.bb[2] || o.bb[3] < a.bb[1] || o.bb[1] > a.bb[3]));
    let n = 0, c = 0, N = 60;
    for(let tries = 0; tries < 3 && !n; tries++, N *= 4){
      for(let i = 0; i < N; i++) for(let j = 0; j < N; j++){
        const x = a.bb[0] + (a.bb[2] - a.bb[0]) * (i + 0.5) / N, y = a.bb[1] + (a.bb[3] - a.bb[1]) * (j + 0.5) / N;
        if(!inside(x, y, a)) continue;
        n++; if(near.some(o => inside(x, y, o))) c++;
      }
    }
    if(!n) continue;
    const r = c / n, w = (a.bb[2] - a.bb[0]) * (a.bb[3] - a.bb[1]) * n / (N / 4) ** 2;
    shapes++; total += w; cov += w * r; if(r >= 0.9) good++; else poor.push([f.properties.n, Math.round(r * 100)]);
  }
  console.log("MATCH", t, "| names", uniq.length, "found", uniq.length - miss.length, "missing", JSON.stringify(miss), "| shapes", shapes, "at least 90% covered", good, "| area covered %", Math.round(100 * cov / total), "| under 90%", JSON.stringify(poor).slice(0, 1500));
}
const codes = {}; for(const a of open){ const k = a.code + " " + (/sanctuary/i.test(a.name) ? "sanctuary" : /wildlife management/i.test(a.name) ? "wma" : /park/i.test(a.name) ? "park" : a.name ? "other" : "unnamed"); codes[k] = (codes[k] || 0) + 1; }
console.log("KINDS", JSON.stringify(codes));
console.log("SANCT", JSON.stringify([...new Set(open.map(a => a.name).filter(n => /sanctuary/i.test(n)))]));
const m = await get("https://data.novascotia.ca/api/views/k3u4-5mnw.json");
console.log("META updated", new Date((m.rowsUpdatedAt || 0) * 1000).toISOString().slice(0, 10), "| description", JSON.stringify(m.description || "").slice(0, 700), "| licence", JSON.stringify(m.license));
