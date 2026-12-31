// Test helper: opens the app in a real headless Chrome, checks the 1983 guide layer is off until ticked,
// taps every route, lake outline and put-in and checks the right details open, then checks it stays on after a reload.
// Usage: node tools/canoe-guide-chrome.mjs <app url>
import { spawn } from "node:child_process";
import fs from "node:fs";
const [APP] = process.argv.slice(2);
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=9336", "--user-data-dir=/tmp/cg", "--window-size=412,860", "about:blank"], {stdio: "ignore"});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for(let i = 0; i < 30 && !targets; i++){ await sleep(500); try{ targets = await (await fetch("http://127.0.0.1:9336/json")).json(); }catch(e){} }
const cdp = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
await new Promise(r => cdp.onopen = r);
let n = 0, bad = 0; const waits = {};
cdp.onmessage = e => { const m = JSON.parse(e.data); if(m.id && waits[m.id]) waits[m.id](m);
  if(m.method === "Runtime.exceptionThrown"){ bad++; console.log("page error:", JSON.stringify(m.params.exceptionDetails).slice(0, 400)); } };
const send = (method, params = {}) => new Promise(r => { const id = ++n; waits[id] = r; cdp.send(JSON.stringify({id, method, params})); });
const ev = async js => { const r = await send("Runtime.evaluate", {expression: js, awaitPromise: true, returnByValue: true}); return r.result && (r.result.exceptionDetails ? "threw " + JSON.stringify(r.result.exceptionDetails).slice(0, 300) : r.result.result.value); };
const check = (ok, label) => { ok = ok === true; console.log((ok ? "ok   " : "FAIL ") + label); if(!ok) bad++; };
// how many of the guide's shapes are on the map (app.js keeps its names to itself; NSH.map is the handle it shares)
const SHAPES = `(() => { let c = 0; NSH.map.eachLayer(l => { if(l.options && (l.options.color === "#6d28d9" || l.options.fillColor === "#6d28d9")) c++; }); return c; })()`;
const box = `document.querySelector('#layers input[data-k="guide"]')`;
const shot = async name => { const s = await send("Page.captureScreenshot", {format: "png"}); fs.writeFileSync(name, Buffer.from(s.result.data, "base64")); };
await send("Runtime.enable"); await send("Page.enable");
await send("Page.navigate", {url: APP}); await sleep(3000);
await ev(`localStorage.setItem("welcomeDone", "1"); localStorage.setItem("modes", JSON.stringify(["hunt"])); localStorage.setItem("nsprdOk", "1")`);
await send("Page.reload", {}); await sleep(12000);
check(await ev(`${SHAPES} === 0 && !${box}.checked`), "off until ticked");
await ev(`${box}.click()`); await sleep(1500);
const shapes = await ev(SHAPES);
check(shapes > 100, "ticking shows the layer: " + shapes + " shapes");
// one tap target for each route: a point along its line or lake outline, else its put-in
// (route 75's lake is also crossed by route 89, so its spot is taken further round the outline)
const spots = await ev(`(async () => { const d = await (await fetch("canoe-guide.geojson")).json(); const out = {};
  for(const f of d.features){ const id = f.properties.id, g = f.geometry; if(out[id] && (g.type === "Point" || out[id].line)) continue;
    const c = g.type === "Point" ? g.coordinates : g.coordinates[Math.floor(g.coordinates.length * (id === 75 ? 0.1 : 0.4))];
    out[id] = {id, name: d.routes[id].name, ll: [c[1], c[0]], line: g.type !== "Point"}; }
  return Object.values(out); })()`);
console.log("routes:", spots.length);
let hit = 0; const missed = [];
for(const s of spots){
  const p = await ev(`(async () => { const map = NSH.map; map.closePopup(); map.setView(${JSON.stringify(s.ll)}, 15, {animate:false}); await new Promise(r => setTimeout(r, 500));
    const p = map.latLngToContainerPoint(${JSON.stringify(s.ll)}), b = map.getContainer().getBoundingClientRect(); return [p.x + b.left, p.y + b.top]; })()`);
  for(const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", {type, x: p[0], y: p[1], button: "left", clickCount: 1});
  await sleep(350);
  const title = await ev(`(document.querySelector('.leaflet-popup-content b') || {}).textContent || ""`);
  if(title === s.name) hit++; else missed.push(s.id + " " + s.name + " (got: " + title + ")");
  if(s.id === 2){ await shot("guide-popup.png"); console.log("popup text:", await ev(`document.querySelector('.leaflet-popup-content').innerText`)); }
}
check(missed.length === 0, "tapped " + hit + " of " + spots.length + (missed.length ? "; missed: " + missed.join(", ") : ""));
check(await ev(`!document.querySelector('img.leaflet-marker-icon[src*="marker-icon"]')`), "tapping a route drops no pin");
await ev(`NSH.map.closePopup(); NSH.map.setView([45.1, -63.3], 7, {animate:false})`); await sleep(2500); await shot("guide-province.png");
await send("Page.reload", {}); await sleep(8000);
check(await ev(`${box}.checked && ${SHAPES} > 100`), "still on after reload");
check(await ev(`(async () => !!(await caches.match("canoe-guide.geojson")))()`), "kept for offline use");
await ev(`${box}.click()`); await sleep(500);
check(await ev(`${SHAPES} === 0`), "unticking hides it");
console.log(bad ? bad + " problem(s)" : "all good");
chrome.kill(); process.exit(bad ? 1 : 0);
