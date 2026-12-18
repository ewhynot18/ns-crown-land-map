// Test helper: opens the live app in a real headless Chrome and, from the app's own page (its origin and CSP),
// opens the party relay socket for a party code, the way the app does. Prints whether it opened and what came back.
// Usage: node tools/chromecheck.mjs <CODE> <relay base> <app url>
import { spawn } from "node:child_process";
const [code, BASE, APP] = process.argv.slice(2);
const enc = new TextEncoder();
const h = await crypto.subtle.digest("SHA-256", enc.encode("ns-crown-party:" + code));
const topic = "nscl_" + Array.from(new Uint8Array(h)).slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join("");
const base = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits"]);
const sk = Buffer.from(await crypto.subtle.deriveBits({name:"PBKDF2", salt:enc.encode("ns-hunting-store-key"), iterations:100000, hash:"SHA-256"}, base, 256)).toString("base64url");
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=9333", "--user-data-dir=/tmp/cc", "about:blank"], {stdio: "ignore"});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for(let i = 0; i < 30 && !targets; i++){ await sleep(500); try{ targets = await (await fetch("http://127.0.0.1:9333/json")).json(); }catch(e){} }
const page = targets.find(t => t.type === "page");
const cdp = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => cdp.onopen = r);
let n = 0; const waits = {};
cdp.onmessage = e => { const m = JSON.parse(e.data); if(m.id && waits[m.id]) waits[m.id](m); if(m.method === "Runtime.consoleAPICalled") console.log("console:", m.params.args.map(a => a.value).join(" ")); if(m.method === "Log.entryAdded") console.log("log:", m.params.entry.text); };
const send = (method, params = {}) => new Promise(r => { const id = ++n; waits[id] = r; cdp.send(JSON.stringify({id, method, params})); });
await send("Runtime.enable"); await send("Log.enable");
await send("Page.navigate", {url: APP});
await sleep(6000);
const url = BASE.replace(/^http/, "ws") + "/live/" + topic + "?since=" + (Date.now() - 600000);
const js = `new Promise(res => { const out = []; let s;
  try{ s = new WebSocket(${JSON.stringify(url)}, ["nscl.v1", ${JSON.stringify("k." + sk)}]); }catch(e){ return res("threw " + e.message); }
  s.onopen = () => out.push("open, protocol " + s.protocol);
  s.onmessage = e => out.push("frame " + String(e.data).slice(0, 80));
  s.onerror = () => out.push("error");
  s.onclose = e => out.push("closed " + e.code);
  setTimeout(() => { try{ s.close(); }catch(e){} res(out.join(" | ")); }, 6000); })`;
const r = await send("Runtime.evaluate", {expression: js, awaitPromise: true, returnByValue: true});
console.log("from the app page:", JSON.stringify(r.result && r.result.result && r.result.result.value));
const ua = await send("Runtime.evaluate", {expression: "location.href + ' ' + navigator.userAgent", returnByValue: true});
console.log("page:", ua.result.result.value);
chrome.kill(); process.exit(0);
