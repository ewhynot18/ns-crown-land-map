// Test helper: opens the app in a real headless Chrome and checks backup codes: making one (with markers, tracks,
// scores and offline maps), changes saving by themselves, restoring on a wiped phone (from the first screen and from Layers), a wrong code, and deleting.
// Usage: node tools/backup-server.mjs & then node tools/backup-chrome.mjs
import { spawn } from "node:child_process";
import fs from "node:fs";
const APP = "http://127.0.0.1:8765/";
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=9337", "--user-data-dir=/tmp/bk", "--window-size=412,860", "about:blank"], {stdio: "ignore"});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for(let i = 0; i < 30 && !targets; i++){ await sleep(500); try{ targets = await (await fetch("http://127.0.0.1:9337/json")).json(); }catch(e){} }
const cdp = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
await new Promise(r => cdp.onopen = r);
let n = 0, failed = 0, typed = ""; const waits = {}, errors = [], asked = [];
const send = (method, params = {}) => new Promise(r => { const id = ++n; waits[id] = r; cdp.send(JSON.stringify({id, method, params})); });
cdp.onmessage = e => {
  const m = JSON.parse(e.data);
  if(m.id && waits[m.id]) waits[m.id](m);
  if(m.method === "Runtime.exceptionThrown") errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 400));
  if(m.method === "Page.javascriptDialogOpening"){ asked.push(m.params.message); send("Page.handleJavaScriptDialog", {accept: true, promptText: typed}); }
};
const ev = async js => { const r = await send("Runtime.evaluate", {expression: js, awaitPromise: true, returnByValue: true}); return r.result && (r.result.exceptionDetails ? "threw " + JSON.stringify(r.result.exceptionDetails).slice(0, 300) : r.result.result.value); };
const check = async (name, js, want) => { const got = await ev(js); const ok = JSON.stringify(got) === JSON.stringify(want); if(!ok) failed++; console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : " (got " + JSON.stringify(got) + ", wanted " + JSON.stringify(want) + ")")); };
const shot = async name => { const s = await send("Page.captureScreenshot", {format: "png"}); fs.writeFileSync(name + ".png", Buffer.from(s.result.data, "base64")); };
const click = sel => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const shown = sel => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.getClientRects().length > 0; })()`;
await send("Runtime.enable"); await send("Page.enable");
async function phone(store){
  await send("Page.navigate", {url: APP + "manifest.json"}); await sleep(800);
  await ev(`caches.keys().then(k => Promise.all(k.map(c => caches.delete(c))))`);
  await ev(`localStorage.clear(); ` + Object.entries(store).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join(""));
  await send("Page.navigate", {url: APP}); await sleep(6000);
}
const dump = async () => (await fetch(APP + "dump")).json();
const openBackup = async () => { await click("#layBtn"); await ev(`document.getElementById("layToggle").click()`); await click("#backupBtn"); await sleep(500); };

const A = "11111111-2222-4333-8444-555555555555", B = "ABCD-EFGH-JKLM-NPQR";
console.log("--- a phone with parties makes a code");
// a 40 km zigzag track (2000 points) and a short one
const long = Array.from({length: 2000}, (x, i) => [+(44.3 + i * 0.0002).toFixed(6), +(-64.6 + Math.sin(i / 40) * 0.01).toFixed(6), 1700000000000 + i * 1000, 50]);
const TRACKS = JSON.stringify([{id: "t2", name: "Ridge walk", made: 1798000000000, pts: long}, {id: "t1", name: "To the stand", made: 1797000000000, pts: [[44, -64, null, null], [44.001, -64.001, null, null]]}]);
await phone({welcomeDone: "1", modes: '["hunt","paddle"]', base: "2", markers: '[{"id":"m1","name":"Secret stand","icon":"🪜","lat":44.1234567,"lng":-64.7654321},{"id":"m2","name":"Truck","icon":"🚗","lat":-1.5,"lng":2.5}]',
  offSavedAt: '{"ns":1798000000000}', huntTracks: TRACKS, huntTracksShown: '{"t1":true}', deerHi: '[{"n":"Testy","s":4200,"l":7,"d":1798000000000}]', deerName: '"Testy"', deerRun: '{"level":8,"total":5000,"strikes":1,"t":1798000000000}',
  party: JSON.stringify({code: "", name: "Testy", av: 2, spread: 20, share: false, id: "oldphone"}),
  partyRecent: JSON.stringify([{code: A, name: "Camp crew", last: 2000}, {code: B, name: "Old gang", last: 1000}])});
await openBackup();
await check("offered to make one", shown("#bkMake"), true);
await shot("1-no-code");
await click("#bkMake"); await sleep(2500);
const code = await ev(`localStorage.getItem("backupCode")`);
await check("code looks right", `/^SUN(-[A-HJ-NP-Z2-9]{5}){5}$/.test(${JSON.stringify(code || "")})`, true);
await check("code shown", `document.getElementById("bkCode").textContent`, code);
await check("says saved", `/^Saved /.test(document.getElementById("bkState").textContent)`, true);
await shot("2-code-made");
let rows = await dump(); const sealed = JSON.stringify(rows);
await check("server holds one backup, sealed", JSON.stringify([rows.length, [code, code && code.slice(4), A, B, "Testy", "Camp crew", "Secret", "Ridge walk", "44.12"].some(x => sealed.includes(x))]), [1, false]);

console.log("--- a change saves by itself");
const before = rows[0].b;
await ev(`(() => { const l = JSON.parse(localStorage.getItem("partyRecent")); l[0].last = 9999; localStorage.setItem("partyRecent", JSON.stringify(l)); })()`);
await sleep(22000);
await check("just using a party doesn't write again", JSON.stringify((await dump())[0].b === before), true);
await ev(`(() => { const l = JSON.parse(localStorage.getItem("partyRecent")); l[1].name = "Renamed gang"; localStorage.setItem("partyRecent", JSON.stringify(l)); })()`);
await sleep(22000);
await check("a renamed party does", JSON.stringify((await dump())[0].b !== before), true);

console.log("--- the app is removed and added again: restore from the first screen");
await phone({});
await check("first screen offers it", shown(".modesask .haveCode"), true);
await shot("3-first-screen");
typed = code.toLowerCase().replace(/-/g, " "); asked.length = 0;
await click(".modesask .haveCode"); await sleep(8000);
await check("asked for the code, then to confirm", JSON.stringify([asked.length, /2 parties/.test(asked[1] || "")]), [2, true]);
await check("activities back", `localStorage.getItem("modes")`, '["hunt","paddle"]');
await check("map style back", `localStorage.getItem("base")`, "2");
await check("name and icon back, not in a party", `(() => { const p = JSON.parse(localStorage.getItem("party")); return [p.name, p.av, p.spread, p.share, p.code, p.id === "oldphone"]; })()`, ["Testy", 2, 20, false, "", false]);
await check("parties back", `JSON.parse(localStorage.getItem("partyRecent")).map(x => x.name).sort()`, ["Camp crew", "Renamed gang"]);
await check("markers back as spot and type", `JSON.parse(localStorage.getItem("markers")).map(m => [m.lat, m.lng, m.icon, m.name])`, [[44.12346, -64.76543, "🪜", "Tree stand"], [-1.5, 2.5, "🚗", "Truck"]]);
await check("tracks back, newest first", `JSON.parse(localStorage.getItem("huntTracks")).map(t => [t.name, t.made])`, [["Ridge walk", 1798000000000], ["To the stand", 1797000000000]]);
await check("long track thinned but on the same line", `(() => { const p = JSON.parse(localStorage.getItem("huntTracks"))[0].pts; return [p.length > 20 && p.length < 900, p[0].slice(0, 2), p[p.length - 1][0]]; })()`, [true, [44.3, -64.6], long[1999][0]]);
await check("the shown track still shows", `(() => { const s = JSON.parse(localStorage.getItem("huntTracksShown")), t = JSON.parse(localStorage.getItem("huntTracks")); return [!!s[t[0].id], !!s[t[1].id]]; })()`, [false, true]);
await sleep(20000);
await check("the saved offline map downloads again by itself", `[Object.keys(JSON.parse(localStorage.getItem("offSavedAt") || "{}")), localStorage.getItem("restoreMaps")]`, [["ns"], null]);
await check("and is really on the phone", `caches.keys().then(k => k.some(c => c.startsWith("crown-ns-")))`, true);
await check("game scores back", `[JSON.parse(localStorage.getItem("deerHi")).map(x => x.s), JSON.parse(localStorage.getItem("deerName")), JSON.parse(localStorage.getItem("deerRun")).level]`, [[4200], "Testy", 8]);
await check("backup stays on", `localStorage.getItem("backupCode")`, code);
await check("safety notice still shows", shown(".nsprd .nsprdbtns .go"), true);
await check("no tour or activity question", `!document.querySelector(".tour") && !document.querySelector(".modesask")`, true);
await click(".nsprd .nsprdbtns .go"); await sleep(1500);
await click("#party"); await sleep(1500);
await check("parties listed to rejoin", `[...document.querySelectorAll("#sheet [data-sw]")].map(b => b.textContent)`, ["Rejoin", "Rejoin"]);
await shot("4-parties-back");

console.log("--- restore from Layers on another phone, with a wrong code first");
await phone({welcomeDone: "1", partyRecent: JSON.stringify([{code: "99999999-2222-4333-8444-555555555555", name: "Mine already", last: 5}])});
await openBackup();
await ev(`document.getElementById("bkIn").value = "SUN-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE"`); await click("#bkRestore"); await sleep(2000);
await check("wrong code says so", `/No backup found/.test(document.getElementById("bkMsg").textContent)`, true);
await ev(`document.getElementById("bkIn").value = ${JSON.stringify(code)}`); await click("#bkRestore"); await sleep(8000);
await check("both lists kept", `JSON.parse(localStorage.getItem("partyRecent")).length`, 3);

console.log("--- too much to fit: thinned and trimmed, never refused");
// 50 tracks of random points can't be thinned, so the oldest have to go
await ev(`(() => { let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  localStorage.setItem("huntTracks", JSON.stringify(Array.from({length: 50}, (x, i) => ({id: "x" + i, name: "Big " + i, made: 1798000000000 - i * 1000, pts: Array.from({length: 1200}, () => [+(44 + rnd()).toFixed(6), +(-64 - rnd()).toFixed(6), null, null])})))); })()`);
await check("the big tracks are on the phone", `JSON.parse(localStorage.getItem("huntTracks")).length`, 50);
await sleep(24000);
await openBackup();
await check("saved, and says what didn't fit", `/Saved .*oldest tracks didn't fit/.test(document.getElementById("bkState").textContent)`, true);
await check("stays under the server's limit", JSON.stringify((await dump())[0].b.length < 192 * 1024), true);

console.log("--- turn off and delete");
await openBackup();
await click("#bkOff"); await click("#bkOff"); await sleep(2500);
await check("gone from the phone", `localStorage.getItem("backupCode")`, null);
await check("gone from the server", JSON.stringify((await dump()).length), 0);
await check("panel back to the start", shown("#bkMake"), true);
if(errors.length){ failed++; console.log("FAIL page errors:\n" + errors.join("\n")); }
console.log(failed ? failed + " check(s) failed" : "All checks passed");
chrome.kill(); process.exit(failed ? 1 : 0);
