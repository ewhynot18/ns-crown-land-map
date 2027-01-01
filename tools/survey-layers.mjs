// One-off survey: is Valleyview Provincial Park's western part in any other openly licensed layer? Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const get = async u => JSON.parse(await (await fetch(u, {headers:UA, signal:AbortSignal.timeout(300000)})).text());
const B = [-65.333, 44.866, -65.302, 44.883];
const bb = c => { const b = [999, 999, -999, -999]; const walk = a => { if(typeof a[0] === "number"){ b[0] = Math.min(b[0], a[0]); b[1] = Math.min(b[1], a[1]); b[2] = Math.max(b[2], a[0]); b[3] = Math.max(b[3], a[1]); } else a.forEach(walk); }; walk(c); return b; };
const hit = b => !(b[2] < B[0] || b[0] > B[2] || b[3] < B[1] || b[1] > B[3]);
const show = (label, props, geom) => console.log(label, JSON.stringify(bb(geom).map(v => +v.toFixed(4))), JSON.stringify(props).slice(0, 400));
for(const [label, u] of [["PAS", "https://data.novascotia.ca/api/geospatial/ticv-5du5?method=export&format=GeoJSON"], ["DESIGNATED", "https://data.novascotia.ca/api/geospatial/ty4r-gcnk?method=export&format=GeoJSON"]]){
  try{ const d = await get(u); console.log(label, "features", d.features.length); for(const f of d.features) if(f.geometry && hit(bb(f.geometry.coordinates))) show(label, f.properties, f.geometry.coordinates); }
  catch(e){ console.log(label, "failed", e.message); }
}
try{
  const p = new URLSearchParams({where:"1=1", geometry:B.join(","), geometryType:"esriGeometryEnvelope", inSR:"4326", outSR:"4326", spatialRel:"esriSpatialRelIntersects", outFields:"*", returnGeometry:"true", f:"geojson"});
  const d = await get("https://maps-cartes.ec.gc.ca/arcgis/rest/services/CWS_SCF/CPCAD/MapServer/0/query?" + p);
  console.log("CPCAD features", (d.features || []).length, d.error ? JSON.stringify(d.error) : "");
  for(const f of d.features || []) show("CPCAD", f.properties, f.geometry.coordinates);
}catch(e){ console.log("CPCAD failed", e.message); }
