// One-off survey: which delimiter features make up the Amherst Point bird sanctuary. Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const d = JSON.parse(await (await fetch("https://data.novascotia.ca/api/geospatial/k3u4-5mnw?method=export&format=GeoJSON", {headers:UA, signal:AbortSignal.timeout(300000)})).text());
const K = 111320, KX = 78000;
const area = r => { let a = 0; for(let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(a / 2) * K * KX / 10000; };
for(const f of d.features){
  const ls = f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry.coordinates];
  const pts = ls.flat(), x = pts[0][0], y = pts[0][1];
  const near = x > -64.35 && x < -64.05 && y > 45.70 && y < 45.90;
  if(!/amherst|bird sanctuary|chignecto nat/i.test(String(f.properties.name || "")) && !(near && /^DL(GM|PA)/.test(f.properties.feat_code))) continue;
  console.log("F", f.properties.feat_code, "|", f.properties.name, "| first", x.toFixed(3), y.toFixed(3), "| segments", ls.length, "|", ls.map(l => l.length + "pts " + area(l).toFixed(0) + "ha gap " + Math.round(Math.hypot((l[0][0] - l.at(-1)[0]) * KX, (l[0][1] - l.at(-1)[1]) * K))).slice(0, 12).join(", "));
}
