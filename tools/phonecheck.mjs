// Test helper: a real headless Chrome acts as a second phone at a given spot (or with location blocked),
// opens the live app, joins a party by code with a test name, and stays a while. Meanwhile this script
// listens to the party relay itself and prints what that phone sends (decrypted), plus any page errors.
// Two phones (each its own Chrome): "Eli (test)" joins first, then the friend's phone joins; the log shows what each
// sends and each one's member list.
// Usage: node tools/phonecheck.mjs <CODE> <relay base> <app url> "<eli spot>;<friend spot>" [seconds] [name]   (spot = lat,lng or deny)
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

const cdpConn = async url => {
  const c = new WebSocket(url); await new Promise(r => c.onopen = r);
  let n = 0; const w = {}; const on = [];
  c.onmessage = e => { const m = JSON.parse(e.data); if(m.id && w[m.id]) w[m.id](m); else on.forEach(f => f(m)); };
  return {send: (method, params = {}) => new Promise(r => { const id = ++n; w[id] = r; c.send(JSON.stringify({id, method, params})); }), on: f => on.push(f)};
};
const procs = [];
// one phone = its own Chrome (own storage, so its own member id); where = "lat,lng" or "deny"
async function phone(port, name, spot){
  const tag = "[" + name + "] ";
  procs.push(spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=" + port, "--user-data-dir=/tmp/pc" + port + "_" + Date.now(), "about:blank"], {stdio: "ignore"}));
  let ver;
  for(let i = 0; i < 30 && !ver; i++){ await sleep(500); try{ ver = await (await fetch("http://127.0.0.1:" + port + "/json/version")).json(); }catch(e){} }
  const targets = await (await fetch("http://127.0.0.1:" + port + "/json")).json();
  const page = await cdpConn(targets.find(t => t.type === "page").webSocketDebuggerUrl);
  page.on(m => {
    if(m.method === "Runtime.exceptionThrown") console.log(tag + "page error:", (m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
    if(m.method === "Runtime.consoleAPICalled" && /error/.test(m.params.type)) console.log(tag + "console error:", m.params.args.map(a => a.value || a.description).join(" ").slice(0, 300));
  });
  await page.send("Runtime.enable");
  // the phone's GPS: a fixed spot, or location blocked (the same answers a real phone's browser gives)
  const geo = spot === "deny"
    ? "const deny = (ok, err) => setTimeout(() => err && err({code:1, message:'User denied Geolocation', PERMISSION_DENIED:1}), 300);" +
      "navigator.geolocation.getCurrentPosition = deny; navigator.geolocation.watchPosition = (ok, err) => { deny(ok, err); return 1; };"
    : "const fix = () => ({coords:{latitude:" + spot.split(",")[0] + ", longitude:" + spot.split(",")[1] + ", accuracy:12, altitude:null, altitudeAccuracy:null, heading:null, speed:null}, timestamp:Date.now()});" +
      "navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok(fix()), 300);" +
      "navigator.geolocation.watchPosition = ok => { setTimeout(() => ok(fix()), 300); return setInterval(() => ok(fix()), 20000); };";
  await page.send("Page.addScriptToEvaluateOnNewDocument", {source: "(() => {" + geo + "navigator.geolocation.clearWatch = id => clearInterval(id);" +
    "const q = navigator.permissions.query.bind(navigator.permissions); navigator.permissions.query = d => d && d.name === 'geolocation' ? Promise.resolve({state:'" + (spot === "deny" ? "denied" : "granted") + "', onchange:null}) : q(d); })();"});
  await page.send("Page.enable");
  await page.send("Page.navigate", {url: APP});
  await sleep(8000);
  const ev = async js => { const r = await page.send("Runtime.evaluate", {expression: js, awaitPromise: true, returnByValue: true}); return r.result && r.result.result ? r.result.result.value : JSON.stringify(r.result); };
  console.log(tag + "app version:", await ev("caches.keys().then(k => k.filter(x => /app-v/.test(x)).join(','))"));
  console.log(tag + "join:", await ev(`(async () => {
    document.getElementById("party").click(); await new Promise(r => setTimeout(r, 800));
    const s = document.getElementById("sheet");
    const n = s.querySelector("#pName"); if(n){ n.value = ${JSON.stringify(name)}; n.dispatchEvent(new Event("input")); }
    const c = s.querySelector("#pCode"); if(!c) return "no code box: " + s.innerText.slice(0, 200);
    c.value = ${JSON.stringify(code)}; c.dispatchEvent(new Event("input"));
    s.querySelector("#pJoin").click(); await new Promise(r => setTimeout(r, 3000));
    return "ok";
  })()`));
  return {ev, panel: () => ev(`(() => { const s = document.getElementById("sheet"); if(s.hidden) document.getElementById("party").click();
    const l = document.querySelector("#pLive"); return l ? l.innerText.replace(/\\n+/g, " | ").slice(0, 700) : "(no member list)"; })()`)};
}
const [spotA, spotB] = where.split(";");
const eli = await phone(9334, "Eli (test)", spotA || "44.38,-64.52");
await sleep(4000);
const jack = await phone(9335, NAME, spotB || "46.81,-71.21");
await sleep(+secs * 1000);
console.log("Eli's member list:\n" + await eli.panel());
console.log("Jack's member list:\n" + await jack.panel());
procs.forEach(p => p.kill()); relay.close(); process.exit(0);
