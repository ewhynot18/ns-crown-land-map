// Test helper: opens the live app in a real headless Chrome at a stand-in GPS spot, runs the rain and snow heads-up
// check there, prints what it found, then shows a sample banner and saves a screenshot (headsup.png).
// Usage: node tools/headsup-chrome.mjs <app url> <lat> <lng>
import { spawn } from "node:child_process";
import fs from "node:fs";
const [APP, LAT, LNG] = process.argv.slice(2);
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=9334", "--user-data-dir=/tmp/hc", "--window-size=412,860", "about:blank"], {stdio: "ignore"});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for(let i = 0; i < 30 && !targets; i++){ await sleep(500); try{ targets = await (await fetch("http://127.0.0.1:9334/json")).json(); }catch(e){} }
const page = targets.find(t => t.type === "page");
const cdp = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => cdp.onopen = r);
let n = 0; const waits = {};
cdp.onmessage = e => { const m = JSON.parse(e.data); if(m.id && waits[m.id]) waits[m.id](m); if(m.method === "Runtime.exceptionThrown") console.log("page error:", JSON.stringify(m.params.exceptionDetails).slice(0, 300)); };
const send = (method, params = {}) => new Promise(r => { const id = ++n; waits[id] = r; cdp.send(JSON.stringify({id, method, params})); });
const ev = async js => { const r = await send("Runtime.evaluate", {expression: js, awaitPromise: true, returnByValue: true}); return r.result && (r.result.exceptionDetails ? "threw " + JSON.stringify(r.result.exceptionDetails).slice(0, 300) : r.result.result.value); };
await send("Runtime.enable"); await send("Page.enable");
await send("Browser.grantPermissions", {origin: new URL(APP).origin, permissions: ["geolocation"]});
await send("Emulation.setGeolocationOverride", {latitude: +LAT, longitude: +LNG, accuracy: 15});
// skip the first-run tour and disclaimer, as a returning user would
await send("Page.navigate", {url: APP}); await sleep(3000);
await ev(`localStorage.setItem("welcomeDone", "1"); localStorage.setItem("modes", JSON.stringify(["hunt"]))`);
await send("Page.reload", {}); await sleep(15000);
console.log("cache version:", await ev(`caches.keys().then(k => k.join(","))`));
console.log("GPS spot in app:", await ev(`JSON.stringify(NSH.last)`));
console.log("heads-up present:", await ev(`typeof NSHunt.huCheck`));
console.log("check:", await ev(`(async () => { NSHunt.headsUp.at = 0; NSHunt.headsUp.tried = 0; await NSHunt.huCheck(); return JSON.stringify(NSHunt.headsUp.res); })()`));
console.log("banner now:", await ev(`(document.querySelector('.alert.wx') || {}).innerText || "(none)"`));
// a sample banner, to see how it looks
console.log("sample:", await ev(`(() => { NSHunt.headsUp.hideTill = 0; NSHunt.huShow({t1: Date.now() - 8*60000, eta: 45, now: false, kmh: 38, from: 250, km: 28, kind: "Snow"}); return (document.querySelector('.alert.wx') || {}).innerText; })()`));
const shot = await send("Page.captureScreenshot", {format: "png"});
fs.writeFileSync("headsup.png", Buffer.from(shot.result.data, "base64"));
console.log("tap opens:", await ev(`(() => { document.querySelector('.alert.wx').click(); return document.getElementById('sheet') ? (document.getElementById('sheet').dataset.mode + " / radar layer " + NSH.layerOn.radar + " / " + ((document.getElementById('huLine')||{}).textContent || "")) : "no sheet"; })()`));
await sleep(1500);
const shot2 = await send("Page.captureScreenshot", {format: "png"});
fs.writeFileSync("headsup-sheet.png", Buffer.from(shot2.result.data, "base64"));
chrome.kill(); process.exit(0);
