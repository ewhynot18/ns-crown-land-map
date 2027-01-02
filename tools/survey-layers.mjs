// One-off survey: Parks Canada open trails inside Kejimkujik, by location. Reads only.
const UA = {"User-Agent":"ns-hunting-app data survey (GitHub Actions)"};
const d = await (await fetch("https://opendata.arcgis.com/datasets/76e8ea9ddd5b4a67862b57bd450810ce_0.geojson", {headers:UA, signal:AbortSignal.timeout(180000)})).json();
const inBox = f => { const flat = []; const walk = a => { if(typeof a?.[0] === "number") flat.push(a); else (a || []).forEach(walk); }; walk(f.geometry?.coordinates); return flat.some(([x, y]) => x > -65.6 && x < -64.75 && y > 43.8 && y < 44.6); };
const k = d.features.filter(inBox);
console.log("PCK features", d.features.length, "in Keji box", k.length);
console.log("PCK portage/canoe", k.filter(f => /portage|canoe|paddl|canot/i.test(JSON.stringify(f.properties))).length, "| names", k.slice(0, 40).map(f => f.properties.Label_e_5k_less).join("; "));
