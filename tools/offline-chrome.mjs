// Test helper: opens the live app in a real headless Chrome, downloads Nova Scotia and PEI with their buttons in
// Offline maps, prints each line as it goes, updates both again (tick, then Update?), then removes PEI and checks
// Nova Scotia is still there. Exits with an error if any of that doesn't happen.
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
await ev(`localStorage.setItem("welcomeDone", "1"); localStorage.setItem("modes", JSON.stringify(["hunt"])); localStorage.setItem("nsprdOk", "1")`);
await send("Page.reload", {}); await sleep(12000);
console.log("cache version:", await ev(`caches.keys().then(k => k.join(","))`));
const rows = `["ns","pe"].map(k => k + ": " + ((document.querySelector('#sheet small[data-st="' + k + '"]') || {}).textContent || "-")).join(" | ") + " || " + ((document.getElementById('offMsg')||{}).textContent || "")`;
const click = sel => ev(`(() => { const b = document.querySelector('${sel}'); if(b) b.click(); return !!b; })()`);
const check = (good, what) => { console.log((good ? "PASS " : "FAIL ") + what); if(!good) failed = true; };
const has = sel => ev(`!!document.querySelector('${sel}')`);
const caches_ = () => ev(`(async () => { const out = []; for(const k of await caches.keys()) if(/crown-(ns|pe)-|basemap/.test(k)){ const c = (await (await caches.open(k)).keys()).length; if(c) out.push(k + "=" + c); } return out.join(","); })()`);
let failed = false;
const shot = async name => { const s = await send("Page.captureScreenshot", {format: "png"}); fs.writeFileSync(name, Buffer.from(s.result.data, "base64")); };
await ev(`document.getElementById('dl').click()`); await sleep(5000);
console.log("open:", await ev(rows));
for(const round of [1, 2]){
  console.log("--- round " + round);
  for(const k of ["ns", "pe"]){
    const saved = await has(`button.ofb.saved[data-dl="${k}"]`);
    await click(`button[data-dl="${k}"]`);
    if(saved) await click(`button[data-dl="${k}"]`);   // Update?
  }
  let last = "";
  for(let i = 0; i < 120; i++){
    await sleep(3000);
    const s = await ev(rows);
    if(s !== last){ console.log(s); last = s; }
    if(!/Downloading|Waiting/.test(s)) break;
  }
  await shot("offline-" + round + ".png");
  check(await has('button.ofb.saved[data-dl="ns"]') && await has('button.ofb.saved[data-dl="pe"]'), "both show downloaded");
  console.log("saved caches:", await caches_());
}
console.log("--- remove PEI");
await click('button[data-rm="pe"]'); await click('button[data-rm="pe"]'); await sleep(3000);
console.log(await ev(rows));
await shot("offline-3.png");
check(!(await has('button[data-rm="pe"]')) && !/crown-pe-/.test(await caches_()), "PEI removed");
check(await has('button.ofb.saved[data-dl="ns"]') && /crown-ns-/.test(await caches_()), "Nova Scotia still downloaded");
chrome.kill(); process.exit(failed ? 1 : 0);
