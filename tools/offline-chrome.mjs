// Test helper: opens the live app in a real headless Chrome, picks Nova Scotia and PEI in Offline maps, taps Save,
// prints each province's line as it goes and at the end, then taps Save again to check a second download works too.
// Usage: node tools/offline-chrome.mjs <app url>
import { spawn } from "node:child_process";
import fs from "node:fs";
const [APP] = process.argv.slice(2);
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=9335", "--user-data-dir=/tmp/oc", "--window-size=412,860", "about:blank"], {stdio: "ignore"});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for(let i = 0; i < 30 && !targets; i++){ await sleep(500); try{ targets = await (await fetch("http://127.0.0.1:9335/json")).json(); }catch(e){} }
const page = targets.find(t => t.type === "page");
const cdp = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => cdp.onopen = r);
let n = 0; const waits = {};
cdp.onmessage = e => { const m = JSON.parse(e.data); if(m.id && waits[m.id]) waits[m.id](m);
  if(m.method === "Runtime.exceptionThrown") console.log("page error:", JSON.stringify(m.params.exceptionDetails).slice(0, 300));
  if(m.method === "Runtime.consoleAPICalled" && /warn|error/.test(m.params.type)) console.log("console " + m.params.type + ":", m.params.args.map(a => a.value || a.description || "").join(" ").slice(0, 400)); };
const send = (method, params = {}) => new Promise(r => { const id = ++n; waits[id] = r; cdp.send(JSON.stringify({id, method, params})); });
const ev = async js => { const r = await send("Runtime.evaluate", {expression: js, awaitPromise: true, returnByValue: true}); return r.result && (r.result.exceptionDetails ? "threw " + JSON.stringify(r.result.exceptionDetails).slice(0, 300) : r.result.result.value); };
await send("Runtime.enable"); await send("Page.enable");
await send("Page.navigate", {url: APP}); await sleep(3000);
await ev(`localStorage.setItem("welcomeDone", "1"); localStorage.setItem("modes", JSON.stringify(["hunt"])); localStorage.setItem("offlineSet", '["ns","pe"]')`);
await send("Page.reload", {}); await sleep(12000);
console.log("cache version:", await ev(`caches.keys().then(k => k.join(","))`));
const rows = `[...document.querySelectorAll('#sheet small[data-st]')].filter(s => /ns|pe/.test(s.dataset.st)).map(s => s.dataset.st + ": " + s.textContent).join(" | ") + " || " + ((document.getElementById('offMsg')||{}).textContent || "")`;
for(const round of [1, 2]){
  console.log("--- round " + round);
  console.log("open:", await ev(`(async () => { document.getElementById('dl').click(); await new Promise(r => setTimeout(r, 4000)); return ${rows} + " || button: " + document.getElementById('offSave').textContent; })()`));
  await ev(`document.getElementById('offSave').click()`);
  let last = "";
  for(let i = 0; i < 120; i++){
    await sleep(3000);
    const s = await ev(rows);
    if(s !== last){ console.log(s); last = s; }
    if(!/Downloading|Waiting|Saving/.test(s)) break;
  }
  const shot = await send("Page.captureScreenshot", {format: "png"});
  fs.writeFileSync("offline-" + round + ".png", Buffer.from(shot.result.data, "base64"));
  console.log("saved caches:", await ev(`(async () => { const out = []; for(const k of await caches.keys()) if(/crown-(ns|pe)-|basemap/.test(k)) out.push(k + "=" + (await (await caches.open(k)).keys()).length); return out.join(","); })()`));
  await ev(`document.getElementById('shClose') && document.getElementById('shClose').click()`);
  await sleep(1000);
}
chrome.kill(); process.exit(0);
