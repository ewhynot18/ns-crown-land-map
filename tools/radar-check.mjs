// Test helper for the rain and snow heads-up: reads live radar pictures through the app's worker, decodes them here,
// and runs the app's own nowcast code (copied out of hunt.js between its "nowcast:start" and "nowcast:end" lines)
// for a few spots. Read only. Usage: node tools/radar-check.mjs <worker base> [explore]
import zlib from "node:zlib";
import fs from "node:fs";
const [BASE, MODE] = process.argv.slice(2);

// ---- minimal PNG decoder (8-bit grey, RGB, palette, grey+alpha, RGBA; no interlace) -> RGBA ----
function png(buf){
  let p = 8, w, h, bd, ct, il, pal = null, trns = null; const idat = [];
  while(p < buf.length){
    const len = buf.readUInt32BE(p), type = buf.toString("ascii", p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if(type === "IHDR"){ w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; il = d[12]; }
    else if(type === "PLTE") pal = d; else if(type === "tRNS") trns = d; else if(type === "IDAT") idat.push(d); else if(type === "IEND") break;
    p += 12 + len;
  }
  if(il) throw new Error("interlaced png");
  const ch = {0:1, 2:3, 3:1, 4:2, 6:4}[ct], bpp = Math.max(1, ch * bd / 8), stride = Math.ceil(w * ch * bd / 8);
  const raw = zlib.inflateSync(Buffer.concat(idat)), out = Buffer.alloc(stride * h);
  for(let y = 0; y < h; y++){
    const f = raw[y * (stride + 1)], s = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), o = y * stride;
    for(let x = 0; x < stride; x++){
      const A = x >= bpp ? out[o + x - bpp] : 0, B = y ? out[o - stride + x] : 0, Cc = x >= bpp && y ? out[o - stride + x - bpp] : 0;
      let v = s[x];
      if(f === 1) v += A; else if(f === 2) v += B; else if(f === 3) v += (A + B) >> 1;
      else if(f === 4){ const pa = Math.abs(B - Cc), pb = Math.abs(A - Cc), pc = Math.abs(A + B - 2 * Cc); v += pa <= pb && pa <= pc ? A : pb <= pc ? B : Cc; }
      out[o + x] = v & 255;
    }
  }
  const rgba = new Uint8ClampedArray(w * h * 4);
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){
    const i = (y * w + x) * 4, o = y * stride;
    if(ct === 3){
      const k = bd === 8 ? out[o + x] : (out[o + ((x * bd) >> 3)] >> (8 - bd - (x * bd) % 8)) & ((1 << bd) - 1);
      rgba[i] = pal[k * 3]; rgba[i + 1] = pal[k * 3 + 1]; rgba[i + 2] = pal[k * 3 + 2]; rgba[i + 3] = trns && k < trns.length ? trns[k] : 255;
    } else if(ct === 6){ for(let c = 0; c < 4; c++) rgba[i + c] = out[o + x * 4 + c]; }
    else if(ct === 2){ for(let c = 0; c < 3; c++) rgba[i + c] = out[o + x * 3 + c]; rgba[i + 3] = 255; }
    else if(ct === 4){ rgba[i] = rgba[i + 1] = rgba[i + 2] = out[o + x * 2]; rgba[i + 3] = out[o + x * 2 + 1]; }
    else { rgba[i] = rgba[i + 1] = rgba[i + 2] = out[o + x]; rgba[i + 3] = 255; }
  }
  return {w, h, px: rgba, ct, bd};
}

const get = async (u, type) => { const r = await fetch(u); if(!r.ok) throw new Error(u + " -> " + r.status + " " + (await r.text()).slice(0, 200)); return type === "json" ? r.json() : Buffer.from(await r.arrayBuffer()); };
const frame = async (l, box, t) => png(await get(BASE + "/radar?l=" + l + "&s=" + box.s + "&w=" + box.w + "&n=" + box.n + "&e=" + box.e + "&t=" + t));

if(MODE === "explore"){
  for(const l of ["RRAI", "RSNO"]){
    const {times} = await get(BASE + "/radar?l=" + l + "&list=1", "json");
    console.log(l, "frames:", times.length, times[0], "..", times[times.length - 1]);
    const box = {s:42, w:-68, n:48, e:-58}, f = await frame(l, box, times[times.length - 1]);
    const hist = new Map(); let wet = 0;
    for(let i = 0; i < f.px.length; i += 4){ if(f.px[i + 3]){ wet++; const k = f.px.slice(i, i + 4).join(","); hist.set(k, (hist.get(k) || 0) + 1); } }
    console.log(" png", f.w + "x" + f.h, "colour type", f.ct, "bits", f.bd, "non-clear pixels", wet);
    console.log(" colours:", [...hist].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => k + "=" + n).join("  "));
  }
  for(const l of ["RADAR_1KM_RRAI", "RADAR_1KM_RSNO"]){
    try{
      const g = png(await get("https://geo.weather.gc.ca/geomet?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetLegendGraphic&LAYER=" + l + "&FORMAT=image/png&SLD_VERSION=1.1.0"));
      const seen = []; for(let y = 0; y < g.h; y++){ const i = (y * g.w + 8) * 4, k = [...g.px.slice(i, i + 4)].join(","); if(seen[seen.length - 1] !== k) seen.push(k); }
      console.log("legend", l, g.w + "x" + g.h, "colours down x=8:", seen.join("  "));
    }catch(e){ console.log("legend", l, e.message); }
  }
  const cap = (await get("https://geo.weather.gc.ca/geomet?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetCapabilities&LAYER=RADAR_1KM_RRAI")).toString();
  console.log((cap.match(/<Layer[^>]*>\s*<Name>RADAR_1KM_RRAI[\s\S]{0,1500}/) || [""])[0]);
  process.exit(0);
}

// ---- the app's own code ----
const src = fs.readFileSync(new URL("../hunt.js", import.meta.url), "utf8");
const code = src.slice(src.indexOf("// nowcast:start"), src.indexOf("// nowcast:end"));
const api = new Function(code + "\nreturn {nowcast, radarPx, isWet};")();
const SPOTS = [["Bridgewater", 44.38, -64.52], ["Truro", 45.36, -63.28], ["Sydney", 46.14, -60.19], ["Yarmouth", 43.84, -66.12], ["Antigonish", 45.62, -61.99]];
const {times} = await get(BASE + "/radar?l=RRAI&list=1", "json");
const t1 = times[times.length - 1], want = Date.parse(t1 + ":00Z") - 30 * 60000;
const t0 = times.reduce((b, t) => Math.abs(Date.parse(t + ":00Z") - want) < Math.abs(Date.parse(b + ":00Z") - want) ? t : b, times[0]);
const dt = (Date.parse(t1 + ":00Z") - Date.parse(t0 + ":00Z")) / 60000;
console.log("frames", t0, t1, dt + " min apart");
for(const [name, lat, lng] of SPOTS){
  const box = api.radarBox(lat, lng);
  const a = await frame("RRAI", box, t0), b = await frame("RRAI", box, t1);
  const p = api.radarPx(box, b.w, b.h, lat, lng);
  const t = performance.now();
  const r = api.nowcast(a.px, b.px, b.w, b.h, p.x, p.y, p.km, dt);
  console.log(name, JSON.stringify(box), b.w + "x" + b.h, "px", p.x.toFixed(0), p.y.toFixed(0), "km/px", p.km.toFixed(2), "->", JSON.stringify(r), (performance.now() - t).toFixed(0) + " ms");
}
