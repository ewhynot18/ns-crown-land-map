// Temporary: read-only checks of the live app before it's shared publicly (status codes and headers only).
const APP = "https://ns-crown-land.nscl-f057734a.workers.dev", W = "https://ns-crown-markers.nscl-f057734a.workers.dev";
const get = async (u, o = {}) => { try{ const r = await fetch(u, {...o, signal: AbortSignal.timeout(30000)}); return {s: r.status, h: r.headers, t: await r.text()}; }catch(e){ return {s: "ERR " + e.name, h: new Headers(), t: ""}; } };
const served = {};
for(const f of ["", "app.js", "hunt.js", "game.js", "sw.js", "index.html", "manifest.json", "config.json", "vendor/LICENSES.txt"]){
  const r = await get(APP + "/" + f); served[f] = r.t;
  console.log("app /" + f, r.s, "| handle mentions:", (r.t.match(/ewhynot|whynot/gi) || []).length);
}
console.log("version:", (served["sw.js"].match(/crown-app-v\d+/) || [])[0], "| new safety line:", served["app.js"].includes("a bullet goes much farther"), "| new privacy note:", served["index.html"].includes("The app sets no cookies"));
const h = (await get(APP + "/")).h;
for(const k of ["content-security-policy", "strict-transport-security", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy"]) console.log(" ", k + ":", (h.get(k) || "MISSING").slice(0, 90));
for(const f of ["README.md", "worker/src/index.js", "worker/wrangler.toml", ".git/config", "tools/partybot.mjs"]){ const r = await get(APP + "/" + f); console.log("not served?", f, r.s); }
const key = (served["app.js"].match(/ESRI_KEY = "([^"]+)"/) || [])[1];
if(key){
  console.log("::add-mask::" + key);
  const tile = "https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/8/92/82?token=" + key;
  for(const [name, ref] of [["app's own address", APP + "/"], ["another website", "https://example.org/"], ["no referrer", ""], ["old Pages site", "https://ewhynot18.github.io/"]]){
    const r = await get(tile, ref ? {headers: {Referer: ref, Origin: ref.replace(/\/$/, "")}} : {});
    console.log("satellite key from", name.replace(/ewhynot18/g, "x"), "->", r.s, r.h.get("content-type"), /"error"/.test(r.t) ? (r.t.match(/"code":\s*\d+/) || [""])[0] : "");
  }
  const g = await get("https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?f=json&singleLine=Halifax&token=" + key, {headers: {Referer: APP + "/"}});
  console.log("same key on geocoding (should be refused) ->", g.s, /"candidates"/.test(g.t) ? "ALLOWED" : "refused " + ((g.t.match(/"code":\s*\d+/) || [""])[0]));
}
const topic = "nscl_" + "0".repeat(20) + "beef";
const p = async (name, u, o) => { const r = await get(u, o); console.log(name, "->", r.s, r.t.slice(0, 80).replace(/\n/g, " "), o && o.headers && o.headers.Origin ? "| allow-origin: " + r.h.get("access-control-allow-origin").replace(/ewhynot18/g, "x") : ""); };
await p("unknown party's markers", W + "/m/" + topic);
await p("bad party id", W + "/m/abc");
await p("live post with no key", W + "/live/" + topic, {method: "POST", body: "x"});
await p("live read with no key", W + "/live/" + topic + "?since=0");
await p("marker post, junk", W + "/m/" + topic, {method: "POST", headers: {"Content-Type": "application/json"}, body: '{"e":[{"id":"x"}]}'});
await p("weather outside Nova Scotia", W + "/wx?f=WSPD&s=10&w=10&n=11&e=11&nx=2&ny=2");
await p("preflight from another website", W + "/m/" + topic, {method: "OPTIONS", headers: {Origin: "https://example.org"}});
const old = await get("https://ewhynot18.github.io/ns-crown-land-map/sw.js");
console.log("old Pages copy ->", old.s, (old.t.match(/crown-app-v\d+/) || [])[0] || "");
