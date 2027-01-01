// Test helper: opens the app in a real headless Chrome at iPhone size, as someone who has used it before, with a GPS fix
// arriving 1.5 s after launch, and measures whether anything on the map is blown up while the app opens.
// Saves the worst moment and the settled screen as PNGs. Exits with an error on a failure only with --assert.
// Usage: node tools/launch-chrome.mjs <app url> [--assert]
import { spawn } from "node:child_process";
import fs from "node:fs";
const APP = process.argv[2], ASSERT = process.argv.includes("--assert");
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=9337", "--user-data-dir=/tmp/lc", "about:blank"], {stdio: "ignore"});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for(let i = 0; i < 30 && !targets; i++){ await sleep(500); try{ targets = await (await fetch("http://127.0.0.1:9337/json")).json(); }catch(e){} }
const page = targets.find(t => t.type === "page");
const cdp = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => cdp.onopen = r);
let n = 0, frames = []; const waits = {}, errors = [];
const send = (method, params = {}) => new Promise(r => { const id = ++n; waits[id] = r; cdp.send(JSON.stringify({id, method, params})); });
cdp.onmessage = e => { const m = JSON.parse(e.data); if(m.id && waits[m.id]) waits[m.id](m);
  if(m.method === "Runtime.exceptionThrown") errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300));
  if(m.method === "Page.screencastFrame"){ frames.push({at: m.params.metadata.timestamp * 1000, data: m.params.data}); send("Page.screencastFrameAck", {sessionId: m.params.sessionId}); } };
const ev = async js => (await send("Runtime.evaluate", {expression: js, awaitPromise: true, returnByValue: true})).result.result.value;
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", {width: 390, height: 844, deviceScaleFactor: 2, mobile: true});
await send("Emulation.setTouchEmulationEnabled", {enabled: true});
// a made-up spot a short drive from the map's starting point, as a home would be
await send("Page.addScriptToEvaluateOnNewDocument", {source: `
  const pos = {coords: {latitude: 44.27, longitude: -64.50, accuracy: 20, heading: null, speed: 0, altitude: null, altitudeAccuracy: null}, timestamp: Date.now()};
  navigator.geolocation.watchPosition = ok => { setTimeout(() => ok(pos), 1500); return 1; };
  navigator.geolocation.getCurrentPosition = ok => { setTimeout(() => ok(pos), 300); };
  window.__log = [];
  const t0 = performance.now(), tick = () => {
    const c = document.querySelector(".leaflet-overlay-pane canvas");
    const scale = c && c.offsetWidth ? c.getBoundingClientRect().width / c.offsetWidth : 1;
    window.__log.push({at: performance.timeOrigin + performance.now(), t: Math.round(performance.now() - t0), scale, zoom: window.NSH && NSH.map ? NSH.map.getZoom() : null});
    if(performance.now() - t0 < 7000) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);`});
const origin = new URL(APP).origin;
await send("Page.navigate", {url: origin + "/manifest.json"}); await sleep(800);
await ev(`localStorage.clear(); localStorage.setItem("welcomeDone", "1"); localStorage.setItem("modes", '["hunt"]'); localStorage.setItem("installSnooze", String(Date.now() + 1e10))`);
for(const launch of [1, 2]){   // the second launch is "every time after": the phone has opened the app before
  frames = [];
  await send("Page.startScreencast", {format: "png", everyNthFrame: 1});
  await send("Page.navigate", {url: APP}); await sleep(8000);
  await send("Page.stopScreencast");
  const log = await ev("window.__log");
  const worst = log.reduce((a, b) => b.scale > a.scale ? b : a);
  const big = log.filter(r => r.scale > 1.1);
  console.log(`launch ${launch}: largest blow-up ${worst.scale.toFixed(1)}x at ${worst.t} ms (the 23 px GPS dot shows as ${Math.round(23 * worst.scale)} px); blown up in ${big.length} of ${log.length} frames`);
  const zooms = [...new Set(log.map(r => r.zoom).filter(z => z != null))];
  console.log(`launch ${launch}: map zoom levels seen while opening: ${zooms.join(", ")}`);
  if(ASSERT && launch === 2 && zooms.join() !== "15"){ console.log("FAIL a phone that has opened the app before should open at its last spot"); process.exitCode = 1; }
  const near = at => frames.reduce((a, b) => Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a, frames[0]);
  if(big.length) fs.writeFileSync(`launch${launch}-blownup.png`, Buffer.from(near(big[Math.floor(big.length / 3)].at).data, "base64"));
  const s = await send("Page.captureScreenshot", {format: "png"});
  fs.writeFileSync(`launch${launch}-settled.png`, Buffer.from(s.result.data, "base64"));
  console.log(`launch ${launch}: settled on ${await ev("document.querySelector('#status').textContent")}`);
  if(ASSERT && big.length){ console.log("FAIL the map is blown up while the app opens"); process.exitCode = 1; }
}
console.log("page errors:", errors.length ? errors : "none");
if(ASSERT && errors.length) process.exitCode = 1;
chrome.kill(); process.exit(process.exitCode || 0);
