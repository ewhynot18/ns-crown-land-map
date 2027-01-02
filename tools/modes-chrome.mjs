// Test helper: opens the app in a real headless Chrome and checks "My activities": a new phone, a phone that already
// used the app, changing the ticked boxes, the gear shop and the Tools menu. Exits with an error if a check fails.
// Usage: node tools/modes-chrome.mjs <app url>
import { spawn } from "node:child_process";
import fs from "node:fs";
const APP = process.argv[2];
const chrome = spawn(process.env.CHROME || "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=9336", "--user-data-dir=/tmp/mc", "--window-size=412,860", "about:blank"], {stdio: "ignore"});
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets;
for(let i = 0; i < 30 && !targets; i++){ await sleep(500); try{ targets = await (await fetch("http://127.0.0.1:9336/json")).json(); }catch(e){} }
const page = targets.find(t => t.type === "page");
const cdp = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => cdp.onopen = r);
let n = 0, failed = 0; const waits = {}, errors = [];
cdp.onmessage = e => { const m = JSON.parse(e.data); if(m.id && waits[m.id]) waits[m.id](m); if(m.method === "Runtime.exceptionThrown") errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 400)); };
const send = (method, params = {}) => new Promise(r => { const id = ++n; waits[id] = r; cdp.send(JSON.stringify({id, method, params})); });
const ev = async js => { const r = await send("Runtime.evaluate", {expression: js, awaitPromise: true, returnByValue: true}); return r.result && (r.result.exceptionDetails ? "threw " + JSON.stringify(r.result.exceptionDetails).slice(0, 300) : r.result.result.value); };
const check = async (name, js, want) => { const got = await ev(js); const ok = JSON.stringify(got) === JSON.stringify(want); if(!ok) failed++; console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : " (got " + JSON.stringify(got) + ", wanted " + JSON.stringify(want) + ")")); };
const shot = async name => { const s = await send("Page.captureScreenshot", {format: "png"}); fs.writeFileSync(name + ".png", Buffer.from(s.result.data, "base64")); };
await send("Runtime.enable"); await send("Page.enable");
const origin = new URL(APP).origin;
await send("Browser.grantPermissions", {origin, permissions: ["geolocation"]});
await send("Emulation.setGeolocationOverride", {latitude: 44.54, longitude: -65.23, accuracy: 15});
// start over as a given phone: wipe storage, optionally set some, then load the page
async function phone(store, query = ""){
  await send("Page.navigate", {url: origin + "/manifest.json"}); await sleep(800);
  await ev(`localStorage.clear(); ` + Object.entries(store).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join(""));
  await send("Page.navigate", {url: APP + query}); await sleep(7000);
}
const shown = sel => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && e.getClientRects().length > 0; })()`;
const toolNames = `(() => { document.getElementById("sheet").hidden = true; NSHunt.openTools(); return [...document.querySelectorAll("#sheet h3, #sheet .toolbtn .nm")].map(e => e.tagName === "H3" ? "# " + e.textContent : e.firstChild.textContent); })()`;
const gearHeads = `(() => { document.getElementById("sheet").hidden = true; NSHunt.openTools(); document.querySelector('[data-t="gear"]').click(); return [document.querySelector("#sheet h2").firstChild.textContent.trim(), [...document.querySelectorAll("#sheet h3")].map(e => e.textContent), document.querySelectorAll("#sheet .gshop").length]; })()`;
const canoeOn = `(() => { let n = 0; NSH.map.eachLayer(l => { if(l.options && l.options.color === "#0369a1") n++; }); return n > 0; })()`;
const tick = (k, on) => `(() => { const c = document.querySelector('#sheet .modepick input[value="${k}"]'); if(c.checked !== ${on}) c.click(); return c.checked; })()`;
const layerBox = k => `document.querySelector('#layers input[data-k="${k}"]').checked`;

console.log("--- a new phone that picks Paddling");
await phone({});
await check("asked what you do", shown(".modesask"), true);
await check("nothing ticked, Continue greyed out", `[document.querySelectorAll(".modesask input:checked").length, document.querySelector(".modesask .go").disabled]`, [0, true]);
await shot("1-first-open");
await ev(`document.querySelector('.modesask input[value="paddle"]').click(); document.querySelector(".modesask .go").click()`);
await check("tour follows", shown(".tour"), true);
await check("new name on the welcome card", `document.querySelector(".tourcard").textContent.includes("Welcome to Sunstone")`, true);
await ev(`document.querySelector(".tour .tskip").click()`);
await check("disclaimer has no hunting words", `/hunt/i.test(document.querySelector(".nsprdcard").textContent)`, false);
await ev(`document.querySelector(".nsprd .no").click()`); await sleep(1500);
await check("saved", `localStorage.getItem("modes")`, '["paddle"]');
await check("no shooting direction button", shown("#aimBtn"), false);
await check("no game button on the bar", `!!document.getElementById("gameBtn")`, false);
await check("canoe routes drawn", canoeOn, true);
await check("rapids and launches on for paddling", layerBox("water"), true);
await check("gold finds off", layerBox("gocc"), false);
await check("old mine openings on", layerBox("amo"), true);
await check("no deer zone in status", `/Deer zone/.test(document.getElementById("status").textContent)`, false);
await check("no deer zone labels", `document.querySelectorAll(".deerlab").length`, 0);
await check("plain sun chip", `/shooting|hunting/i.test(document.getElementById("sunChip").textContent)`, false);
await check("tools", toolNames, ["Where am I (emergency)", "Measure", "Tracks and GPX", "Wind forecast", "Weather: radar, forecast, moon", "Gear shop"]);
await check("paddling gear", gearHeads, ["Paddling gear", [], 9]);
await shot("2-paddling-gear");

console.log("--- trails and water features around Bridgewater");
await ev(`document.getElementById("sheet").hidden = true; NSH.map.setView([44.38, -64.52], 12, {animate:false})`); await sleep(5000);
const trailPixels = `(() => { let n = 0; for(const l of document.querySelectorAll(".leaflet-tile-pane .leaflet-layer")) if(l.style.zIndex === "7") for(const c of l.querySelectorAll("canvas")){ const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; for(let i = 3; i < d.length; i += 4) if(d[i]) n++; } return n > 500; })()`;
await check("footpaths drawn at zoom 12", trailPixels, true);
await check("rapids and launch dots", `document.querySelectorAll(".leaflet-marker-pane .wdot").length > 0`, true);
await shot("2b-trails-zoom12");
await ev(`document.querySelector(".leaflet-marker-pane .wdot").closest(".leaflet-marker-icon").click()`); await sleep(1000);
await check("a dot says what it is", `/Rapids|Falls|Dam|Boat launch/.test((document.querySelector(".leaflet-popup-content") || {}).textContent || "")`, true);
await shot("2c-dot-popup");
await ev(`NSH.map.closePopup(); NSH.map.setView([44.38, -64.52], 9, {animate:false})`); await sleep(3000);
await check("no dots when zoomed out", `document.querySelectorAll(".leaflet-marker-pane .wdot").length`, 0);
await shot("2d-zoom9");

console.log("--- a phone that already used the app");
await phone({welcomeDone: "1", layers: JSON.stringify({gocc: false})});
await check("not asked", shown(".modesask"), false);
await check("set to Hunting", `localStorage.getItem("modes")`, '["hunt"]');
await check("shooting direction button", shown("#aimBtn"), true);
await check("canoe routes still drawn", canoeOn, true);
await check("rapids and launches off for hunting", layerBox("water"), false);
await check("their own gold setting kept", layerBox("gocc"), false);
await check("deer zone labels", `document.querySelectorAll(".deerlab").length > 0`, true);
await check("tools", toolNames, ["# Hunting", "Today: legal hours and seasons", "Oh Deer! (game)", "# Everyone", "Where am I (emergency)", "Measure", "Tracks and GPX", "Wind forecast and scent", "Weather: radar, forecast, moon", "Gear shop"]);
await shot("3-hunting-tools");
await check("Oh Deer! opens from Tools", `(() => { document.querySelector('[data-t="ohdeer"]').click(); return !document.querySelector(".gm").hidden; })()`, true);
await ev(`ohDeer.close()`);
await check("hunting gear", gearHeads, ["Hunting gear", [], 12]);

console.log("--- ticking more boxes under Layers");
await ev(`document.getElementById("sheet").hidden = true; document.getElementById("modesBtn").click()`);
await ev(tick("paddle", true)); await ev(tick("hike", true));
await check("mixed gear", gearHeads, ["Gear", ["Hunting", "Paddling", "Hiking"], 27]);
await shot("4-mixed-gear");
await ev(`document.getElementById("sheet").hidden = true; document.getElementById("modesBtn").click()`);
await ev(`(() => { const p = JSON.parse(localStorage.getItem("party") || "{}"); return p; })()`);
await ev(tick("hunt", false));
await check("button goes when Hunting is unticked", shown("#aimBtn"), false);
await check("deer zone labels go", `document.querySelectorAll(".deerlab").length`, 0);
await check("game leaves Tools", toolNames, ["Where am I (emergency)", "Measure", "Tracks and GPX", "Wind forecast", "Weather: radar, forecast, moon", "Gear shop"]);
await ev(`document.getElementById("sheet").hidden = true; document.getElementById("modesBtn").click()`);
await ev(tick("paddle", false));
await check("canoe routes go for hiking only", canoeOn, false);
await check("the last box can't be unticked", tick("hike", false), true);
await ev(tick("hunt", true));
await check("Hunting comes back", shown("#aimBtn"), true);
await ev(`document.getElementById("sheet").hidden = true; document.getElementById("layBtn").click()`); await sleep(500);
await shot("5-layers");

console.log("--- a shared paddling link on a new phone");
await phone({}, "?for=paddling");
await check("Paddling already ticked", `[...document.querySelectorAll(".modesask input:checked")].map(i => i.value)`, ["paddle"]);
await check("address tidied", `location.search`, "");

console.log("--- closed before answering");
await phone({modesAsk: "1", welcomeDone: "1"});
await check("asked again", shown(".modesask"), true);

errors.forEach(e => console.log("page error:", e));
console.log(failed || errors.length ? "FAILED: " + failed + " checks, " + errors.length + " page errors" : "ALL PASSED");
chrome.kill(); process.exit(failed || errors.length ? 1 : 0);
