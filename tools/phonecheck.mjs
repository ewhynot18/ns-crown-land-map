// Test helper: a real headless Chrome acts as a second phone at a given spot (or with location blocked),
// opens the live app, joins a party by code with a test name, and stays a while. Meanwhile this script
// listens to the party relay itself and prints what that phone sends (decrypted), plus any page errors.
// Usage: node tools/phonecheck.mjs <CODE> <relay base> <app url> <lat,lng | deny> [seconds] [name]
import { spawn } from "node:child_process";
const [code, BASE, APP, where, secs = "45", NAME = "Jack (test)"] = process.argv.slice(2);
const enc = new TextEncoder();
const h = await crypto.subtle.digest("SHA-256", enc.encode("ns-crown-party:" + code));
const topic = "nscl_" + Array.from(new Uint8Array(h)).slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join("");
const base = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveKey", "deriveBits"]);
const key = await crypto.subtle.deriveKey({name:"PBKDF2", salt:enc.encode("ns-crown-land-map"), iterations:100000, hash:"SHA-256"}, base, {name:"AES-GCM", length:256}, false, ["decrypt"]);
const sk = Buffer.from(await crypto.subtle.deriveBits({name:"PBKDF2", salt:enc.encode("ns-hunting-store-key"), iterations:100000, hash:"SHA-256"}, base, 256)).toString("base64url");
const open = async s => { const [iv, ct] = s.split("."); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM", iv:Buffer.from(iv, "base64")}, key, Buffer.from(ct, "base64")))); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const t0 = Date.now();
const relay = new WebSocket(BASE.replace(/^http/, "ws") + "/live/" + topic + "?since=" + t0, ["nscl.v1", "k." + sk]);
relay.onmessage = async e => { if(e.data === "pong") return; const f = JSON.parse(e.data); if(f.m){ try{ const m = await open(f.m); if(m.lat != null) m.lat = "(set)", m.lng = "(set)"; console.log("relay heard:", JSON.stringify(m).slice(0, 300)); }catch(x){ console.log("relay heard something it couldn't open"); } } };
await new Promise(r => relay.onopen = r);
console.log("listening to the party relay");

const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=9334", "--user-data-dir=/tmp/pc" + Date.now(), "about:blank"], {stdio: "ignore"});
let ver;
for(let i = 0; i < 30 && !ver; i++){ await sleep(500); try{ ver = await (await fetch("http://127.0.0.1:9334/json/version")).json(); }catch(e){} }
const cdpConn = async url => {
  const c = new WebSocket(url); await new Promise(r => c.onopen = r);
  let n = 0; const w = {}; const on = [];
  c.onmessage = e => { const m = JSON.parse(e.data); if(m.id && w[m.id]) w[m.id](m); else on.forEach(f => f(m)); };
  return {send: (method, params = {}) => new Promise(r => { const id = ++n; w[id] = r; c.send(JSON.stringify({id, method, params})); }), on: f => on.push(f)};
};
const browser = await cdpConn(ver.webSocketDebuggerUrl);
const origin = new URL(APP).origin;
if(where === "deny") await browser.send("Browser.setPermission", {permission: {name: "geolocation"}, setting: "denied", origin});
else await browser.send("Browser.grantPermissions", {permissions: ["geolocation"], origin});
const targets = await (await fetch("http://127.0.0.1:9334/json")).json();
const page = await cdpConn(targets.find(t => t.type === "page").webSocketDebuggerUrl);
page.on(m => {
  if(m.method === "Runtime.exceptionThrown") console.log("page error:", (m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
  if(m.method === "Runtime.consoleAPICalled" && /error|warn/.test(m.params.type)) console.log("console " + m.params.type + ":", m.params.args.map(a => a.value || a.description).join(" ").slice(0, 300));
});
await page.send("Runtime.enable");
if(where !== "deny"){ const [la, ln] = where.split(",").map(Number); await page.send("Emulation.setGeolocationOverride", {latitude: la, longitude: ln, accuracy: 10}); }
await page.send("Page.enable");
await page.send("Page.navigate", {url: APP});
await sleep(8000);
const ev = async js => { const r = await page.send("Runtime.evaluate", {expression: js, awaitPromise: true, returnByValue: true}); return r.result && r.result.result ? r.result.result.value : JSON.stringify(r.result); };
console.log("app version:", await ev("caches.keys().then(k => k.join(','))"));
console.log("join:", await ev(`(async () => {
  document.getElementById("party").click(); await new Promise(r => setTimeout(r, 800));
  const s = document.getElementById("sheet");
  const n = s.querySelector("#pName"); if(n){ n.value = ${JSON.stringify(NAME)}; n.dispatchEvent(new Event("input")); }
  const c = s.querySelector("#pCode"); if(!c) return "no code box: " + s.innerText.slice(0, 200);
  c.value = ${JSON.stringify(code)}; c.dispatchEvent(new Event("input"));
  s.querySelector("#pJoin").click(); await new Promise(r => setTimeout(r, 3000));
  return "ok";
})()`));
await sleep(+secs * 1000);
console.log("phone's party panel:\n" + await ev(`(() => { const s = document.getElementById("sheet"); return s.hidden ? "(closed)" : s.innerText.replace(/\\n+/g, " | ").slice(0, 900); })()`));
console.log("status bar:", await ev(`(document.getElementById("status") || {}).innerText`));
chrome.kill(); relay.close(); process.exit(0);
