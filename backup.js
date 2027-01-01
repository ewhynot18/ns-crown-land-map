// Backup code: the party list, settings, markers, tracks, game scores and which offline maps are downloaded, sealed
// on this phone with a long random code and kept on the app's own Cloudflare worker. No accounts. The worker gets an id, a write key (both worked out from the code) and ciphertext:
// never the code and never the key that opens it, so it can't read a backup and nobody can recover a lost code.
// Once a code exists, changes are saved by themselves. Kept small: a marker is its spot and type, a track is its line
// (thinned), and an offline map is just its name, so it downloads again on restore.
(() => {
const CODE_KEY = "backupCode", SAVED_KEY = "backupSaved", MAPS_KEY = "restoreMaps";
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // 32 letters and digits: no 0 or O, no 1 or I
// the settings that go in (party list and your name and icon are handled on their own below)
const SETTINGS = ["modes", "layers", "layersSet", "base", "provOn", "offlineSet", "huntWxWarn", "huntRadarKind"];
const enc = new TextEncoder();
const get = k => { try{ return localStorage.getItem(k); }catch(e){ return null; } };
const set = (k, v) => { try{ localStorage.setItem(k, v); return true; }catch(e){ return false; } };
const drop = k => { try{ localStorage.removeItem(k); }catch(e){} };
const parse = (s, d) => { try{ const v = JSON.parse(s); return v == null ? d : v; }catch(e){ return d; } };
const b64 = buf => { const b = new Uint8Array(buf); let s = "";   // in pieces: a big backup is too much for one call
  for(let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const hex = buf => Array.from(new Uint8Array(buf), x => x.toString(16).padStart(2, "0")).join("");

// 25 random characters (125 bits), shown as SUN-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX
const format = c => "SUN-" + c.match(/.{5}/g).join("-");
const newCode = () => format(Array.from(crypto.getRandomValues(new Uint8Array(25)), x => ABC[x % 32]).join(""));
function cleanCode(v){
  let c = String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if(c.length === 28 && c.startsWith("SUN")) c = c.slice(3);
  return c.length === 25 && [...c].every(x => ABC.includes(x)) ? format(c) : "";
}
async function keys(code){
  const base = await crypto.subtle.importKey("raw", enc.encode(code), "HKDF", false, ["deriveBits", "deriveKey"]);
  const use = info => ({name:"HKDF", hash:"SHA-256", salt:enc.encode("sunstone-backup-v1"), info:enc.encode(info)});
  const auth = await crypto.subtle.deriveBits(use("auth"), base, 256);
  return {
    id: hex(await crypto.subtle.deriveBits(use("id"), base, 128)),
    auth: b64(auth).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
    key: await crypto.subtle.deriveKey(use("enc"), base, {name:"AES-GCM", length:256}, false, ["encrypt", "decrypt"])
  };
}

// ---------- what goes in a backup ----------
// marker types by number. The numbers are stored in backups, so only ever add to the end of this list.
const TYPES = ["🦌","🛖","🪜","📷","🐾","🎯","🌽","🍎","💧","🚗","⛺","🔥","🥾","🌲","🎣","🏠","⚠️","📍","⭐"];
const TYPE_NAMES = ["Deer seen","Ground blind","Tree stand","Trail camera","Tracks / rub / scrape","Shot / deer down","Bait pile","Food source","Water","Truck","Camp","Fire","Trailhead","Landmark tree","Fishing spot","House / no hunting","Hazard","Spot","Favourite"];
const SPOT = TYPES.indexOf("📍");
const MAX_MARKERS = 4000, MAX_PLAIN = 140000;   // characters: keeps the sealed backup under the worker's limit
const round5 = n => Math.round(n * 1e5) / 1e5;
const onEarth = (lat, lng) => isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

// a track's line as one short string (Google's "encoded polyline", about 1 m steps)
function pack(pts){
  let out = "", la = 0, ln = 0;
  const num = v => { v = v < 0 ? ~(v << 1) : v << 1; while(v >= 32){ out += String.fromCharCode((32 | (v & 31)) + 63); v >>>= 5; } out += String.fromCharCode(v + 63); };
  for(const p of pts){ const a = Math.round(p[0] * 1e5), b = Math.round(p[1] * 1e5); num(a - la); num(b - ln); la = a; ln = b; }
  return out;
}
function unpack(s){
  const pts = []; let i = 0, la = 0, ln = 0;
  const num = () => { let v = 0, shift = 0, c; do{ c = s.charCodeAt(i++) - 63; v |= (c & 31) << shift; shift += 5; }while(c >= 32 && i < s.length); return v & 1 ? ~(v >>> 1) : v >>> 1; };
  while(i < s.length && pts.length < 20000){ la += num(); ln += num(); if(onEarth(la / 1e5, ln / 1e5)) pts.push([la / 1e5, ln / 1e5, null, null]); }
  return pts;
}
// leave out points closer than tol metres to the line through their neighbours (Douglas-Peucker)
function thin(pts, tol){
  if(pts.length < 3) return pts;
  const ky = 111320, kx = ky * Math.cos(pts[0][0] * Math.PI / 180), keep = new Uint8Array(pts.length), todo = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while(todo.length){
    const [a, b] = todo.pop();
    const ax = pts[a][1] * kx, ay = pts[a][0] * ky, dx = pts[b][1] * kx - ax, dy = pts[b][0] * ky - ay, len = dx * dx + dy * dy;
    let far = 0, at = 0;
    for(let i = a + 1; i < b; i++){
      const px = pts[i][1] * kx - ax, py = pts[i][0] * ky - ay;
      const u = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
      const d = (px - u * dx) ** 2 + (py - u * dy) ** 2;
      if(d > far){ far = d; at = i; }
    }
    if(far > tol * tol){ keep[at] = 1; todo.push([a, at], [at, b]); }
  }
  return pts.filter((p, i) => keep[i]);
}
const goodPts = t => (Array.isArray(t && t.pts) ? t.pts : []).filter(p => Array.isArray(p) && onEarth(p[0], p[1]));
// [name, when (seconds), line, shown on the map]
function packTracks(tol){
  const shown = parse(get("huntTracksShown"), {}) || {};
  return (parse(get("huntTracks"), []) || []).filter(t => goodPts(t).length >= 2).slice(0, 50)
    .map(t => [String(t.name || "Track").slice(0, 60), Math.round((+t.made || 0) / 1000), pack(thin(goodPts(t), tol)), shown[t.id] ? 1 : 0]);
}
let trackMemo = ["", []];   // thinning is only redone when the tracks change
function tracks(){
  const raw = (get("huntTracks") || "") + "|" + (get("huntTracksShown") || "");
  if(raw !== trackMemo[0]) trackMemo = [raw, packTracks(8)];
  return trackMemo[1];
}
// [latitude, longitude, type]
const markers = () => (parse(get("markers"), []) || []).filter(m => m && onEarth(m.lat, m.lng)).slice(-MAX_MARKERS)
  .map(m => [round5(m.lat), round5(m.lng), TYPES.includes(m.icon) ? TYPES.indexOf(m.icon) : SPOT]);
function cleanScores(list){
  return (Array.isArray(list) ? list : []).filter(x => x && isFinite(x.s))
    .map(x => ({n:String(x.n || "Hunter").slice(0, 16), s:+x.s, l:+x.l || 1, d:+x.d || 0})).sort((a, b) => b.s - a.s).slice(0, 10);
}
function game(){
  const run = parse(get("deerRun"), null), g = {hi:cleanScores(parse(get("deerHi"), []))};
  const name = parse(get("deerName"), "");
  if(name) g.name = String(name).slice(0, 16);
  if(run && run.level) g.run = run;
  return g;
}
const cleanMaps = list => [...new Set((Array.isArray(list) ? list : []).filter(k => typeof k === "string" && /^[a-z]{2}$/.test(k)))].sort();
// areas still to download after a restore: {code: times tried}
const waiting = () => parse(get(MAPS_KEY), {}) || {};
const savedAt = () => parse(get("offSavedAt"), {}) || {};   // set by the app when an area's download finishes
// downloaded on this phone, plus any still waiting to download after a restore
const maps = () => cleanMaps(Object.keys(savedAt()).concat(Object.keys(waiting())));

function cleanParties(list){
  const out = [], seen = new Set();
  for(const x of Array.isArray(list) ? list : []){
    if(!x || typeof x.code !== "string" || !/^\S{4,100}$/.test(x.code) || seen.has(x.code)) continue;
    seen.add(x.code);
    out.push({code:x.code, name:String(x.name || "").slice(0, 40) || "Party " + x.code.slice(0, 4), last:+x.last || 0});
  }
  return out.slice(0, 50);
}
function collect(){
  const p = parse(get("party"), {}) || {};
  const list = cleanParties(parse(get("partyRecent"), []));
  if(p.code && !list.some(x => x.code === p.code)) list.unshift({code:p.code, name:"Party " + p.code.slice(0, 4), last:Date.now()});
  const settings = {};
  for(const k of SETTINGS){ const v = get(k); if(v != null && v.length < 4000) settings[k] = v; }
  return {v:1, me:{name:String(p.name || "").slice(0, 30), av:+p.av || 0, spread:+p.spread || 15, share:p.share !== false},
    current:p.code || "", parties:list, settings, markers:markers(), tracks:tracks(), game:game(), maps:maps()};
}
// what counts as a change: not when a party was last used or the order of the list, so just opening the app
// on an old phone doesn't write over a newer backup
async function fingerprint(d){
  const s = JSON.stringify([d.me, d.current, d.parties.map(x => x.code + "\n" + x.name).sort(), SETTINGS.map(k => d.settings[k] || ""),
    d.markers || [], d.tracks || [], d.game || {}, d.maps || []]);
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}

// ---------- the worker ----------
const config = () => fetch("config.json", {cache:"no-cache"}).then(r => r.json()).then(c => {
  const u = (c && c.store) || "";
  return /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost):)/.test(u) ? u.replace(/\/$/, "") : "";
}).catch(() => "");
async function call(k, method, body){
  const store = await config();
  if(!store) throw new Error("no server");
  const headers = {"X-Backup-Key":k.auth};
  if(body) headers["Content-Type"] = "text/plain";
  return fetch(store + "/b/" + k.id, {method, headers, body, cache:"no-store", signal:AbortSignal.timeout(15000)});
}
const fail = status => { const e = new Error(status); e.status = status; return e; };
// big backups are gzipped before they're sealed (gzip starts 1f 8b, plain ones start with "{")
const stream = (bytes, T) => new Response(new Blob([bytes]).stream().pipeThrough(new T("gzip"))).arrayBuffer().then(b => new Uint8Array(b));
async function bytesOf(d){
  const raw = enc.encode(JSON.stringify(d));
  return raw.length > 16000 && window.CompressionStream ? stream(raw, CompressionStream) : raw;
}
let trimmed = 0;   // tracks left out of the last save because it was too big
async function fit(d){
  let out = await bytesOf(d);
  trimmed = 0;
  for(const tol of [20, 50, 150]){
    if(out.length <= MAX_PLAIN) return out;
    out = await bytesOf(d = Object.assign({}, d, {tracks:packTracks(tol)}));
  }
  while(out.length > MAX_PLAIN && d.tracks.length){   // newest are first, so the oldest go
    trimmed++;
    out = await bytesOf(d = Object.assign({}, d, {tracks:d.tracks.slice(0, -1)}));
  }
  return out;
}
async function upload(code, d){
  const k = await keys(code), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({name:"AES-GCM", iv}, k.key, await fit(d));
  const r = await call(k, "POST", b64(iv) + "." + b64(ct));
  if(!r.ok) throw fail(r.status);
}
async function download(code){
  const k = await keys(code), r = await call(k, "GET");
  if(r.status === 404) return null;
  if(!r.ok) throw fail(r.status);
  const j = await r.json(), [iv, ct] = String(j.b || "").split(".");
  let plain = new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM", iv:unb64(iv)}, k.key, unb64(ct)));
  if(plain[0] === 0x1f && plain[1] === 0x8b) plain = await stream(plain, DecompressionStream);
  const d = JSON.parse(new TextDecoder().decode(plain));
  if(!d || d.v !== 1 || !d.me || !d.settings) throw new Error("unreadable");
  // backups made before markers, tracks, scores and maps were included just don't have them
  d.parties = cleanParties(d.parties); d.t = +j.t || 0;
  d.markers = (Array.isArray(d.markers) ? d.markers : []).filter(m => Array.isArray(m) && onEarth(m[0], m[1])).slice(0, MAX_MARKERS);
  d.tracks = (Array.isArray(d.tracks) ? d.tracks : []).filter(t => Array.isArray(t) && typeof t[2] === "string").slice(0, 50);
  d.game = d.game && typeof d.game === "object" ? d.game : {};
  d.game.hi = cleanScores(d.game.hi);
  d.maps = cleanMaps(d.maps);
  return d;
}
const why = e => e && e.status === 429 ? "Too many tries from this network. Wait a minute."
  : e && e.status === 503 ? "The backup server is full or busy right now. Try again tomorrow."
  : "Couldn't reach the backup server. Check your signal and try again.";

// ---------- saving by itself ----------
let working = null, lastErr = "", retryAt = 0;
function sync(){
  if(working) return working;
  const code = get(CODE_KEY);
  if(!code || !navigator.onLine || Date.now() < retryAt) return Promise.resolve();
  working = (async () => {
    try{
      const d = collect(), h = await fingerprint(d);
      if((parse(get(SAVED_KEY), {}) || {}).h === h) return;
      await upload(code, d);
      if(get(CODE_KEY) === code) set(SAVED_KEY, JSON.stringify({h, t:Date.now()}));
      lastErr = "";
    }catch(e){ lastErr = why(e); retryAt = Date.now() + 60000; }
  })().finally(() => { working = null; show(); });
  return working;
}
setTimeout(sync, 4000); setInterval(sync, 20000);
addEventListener("online", () => { retryAt = 0; sync(); });
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "hidden") sync(); });

async function make(){
  if(!navigator.onLine) return "You need signal to make a backup code.";
  const code = newCode(), d = collect();
  try{ await upload(code, d); }catch(e){ return why(e); }
  if(!set(CODE_KEY, code)) return "This phone wouldn't save the code. Free some space and try again.";
  set(SAVED_KEY, JSON.stringify({h:await fingerprint(d), t:Date.now()}));
  lastErr = ""; show(); render();
  return "";
}
// brings a backup onto this phone: asks first, never joins a party by itself, then reloads. Returns what went wrong.
async function restore(input){
  const code = cleanCode(input);
  if(!code) return "That isn't a backup code. It starts with SUN, then 25 letters and numbers (never O, I, 0 or 1).";
  if(!navigator.onLine) return "You need signal to restore.";
  let d;
  try{ d = await download(code); }catch(e){ return e.status ? why(e) : "Couldn't read that backup. " + why(e); }
  if(!d) return "No backup found for that code. Check each letter.";
  const lines = [];
  if(d.me.name) lines.push("• Your name: " + d.me.name);
  if(d.parties.length) lines.push("• " + d.parties.length + (d.parties.length === 1 ? " party" : " parties") + " (tap Rejoin under Party to share your spot again)");
  const count = (n, one) => n + " " + one + (n === 1 ? "" : "s");
  if(d.markers.length) lines.push("• " + count(d.markers.length, "marker"));
  if(d.tracks.length) lines.push("• " + count(d.tracks.length, "track"));
  if(d.game.hi.length || d.game.run) lines.push("• Your Oh Deer! scores");
  lines.push("• Your map and app settings");
  if(d.maps.length) lines.push("• " + count(d.maps.length, "offline map") + ", downloaded again now. They're big, so use Wi-Fi.");
  if(!confirm("Restore this backup?\n\n" + lines.join("\n") + "\n\nThe settings replace the ones on this phone.")) return "";
  if(!await apply(code, d)) return "This phone doesn't have room for the backup. Free some space and try again.";
  location.reload();
  return "";
}
async function apply(code, d){
  const h = await fingerprint(d);
  const mine = parse(get("party"), {}) || {};
  const p = Object.assign({code:"", dir:null, id:"", saved:null}, mine,
    {name:d.me.name || mine.name || "", av:+d.me.av || 0, spread:+d.me.spread || 15});
  if(!mine.code) p.share = d.me.share !== false;   // already in a party on this phone: leave sharing as it is
  // markers, tracks and scores are added to what's here. These go first: if the phone is full, backup stays off,
  // so a half-restored phone can't write over the full backup
  if(!restoreMarkers(d.markers) || !restoreTracks(d.tracks)) return false;
  restoreGame(d.game);
  if(d.maps.length){ const w = waiting(); for(const k of d.maps) if(!savedAt()[k]) w[k] = 0; set(MAPS_KEY, JSON.stringify(w)); }
  set("party", JSON.stringify(p));
  const have = cleanParties(parse(get("partyRecent"), []));
  const list = d.parties.concat(have.filter(x => !d.parties.some(y => y.code === x.code)));
  const last = list.find(x => x.code === d.current);
  if(last) last.last = Date.now();
  list.sort((a, b) => b.last - a.last);
  set("partyRecent", JSON.stringify(list.slice(0, 50)));
  for(const k of SETTINGS) if(typeof d.settings[k] === "string" && d.settings[k].length < 4000) set(k, d.settings[k]);
  drop("modesAsk");
  // restored during the first-open screens: the "Before you head out" notice still has to show
  if(get("welcomeDone") !== "1") set("restoredNew", "1");
  set(CODE_KEY, code);
  set(SAVED_KEY, JSON.stringify({h, t:d.t || Date.now()}));
  return true;
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function restoreMarkers(list){
  if(!list.length) return true;
  const mine = parse(get("markers"), []) || [], key = (lat, lng, t) => round5(lat) + "," + round5(lng) + "," + t;
  const have = new Set(mine.map(m => key(m.lat, m.lng, TYPES.includes(m.icon) ? TYPES.indexOf(m.icon) : SPOT)));
  for(const [lat, lng, type] of list){
    const t = TYPES[type] ? type : SPOT;
    if(have.has(key(lat, lng, t))) continue;
    have.add(key(lat, lng, t));
    mine.push({id:newId(), name:TYPE_NAMES[t], icon:TYPES[t], lat, lng, made:new Date().toLocaleString() + " (from backup)"});
  }
  return set("markers", JSON.stringify(mine));
}
function restoreTracks(list){
  if(!list.length) return true;
  const mine = parse(get("huntTracks"), []) || [], shown = parse(get("huntTracksShown"), {}) || {};
  const key = (name, made) => name + "|" + made;
  const have = new Set(mine.map(t => key(String(t.name || "Track").slice(0, 60), Math.round((+t.made || 0) / 1000))));
  for(const [name, made, line, on] of list){
    const n = String(name || "Track").slice(0, 60), pts = unpack(line);
    if(pts.length < 2 || have.has(key(n, +made || 0))) continue;
    have.add(key(n, +made || 0));
    const id = newId();
    mine.push({id, name:n, made:(+made || 0) * 1000, pts});
    if(on) shown[id] = true;
  }
  mine.sort((a, b) => b.made - a.made);
  return set("huntTracks", JSON.stringify(mine.slice(0, 50))) && set("huntTracksShown", JSON.stringify(shown));
}
function restoreGame(g){
  const seen = new Set(), hi = cleanScores(cleanScores(parse(get("deerHi"), [])).concat(g.hi)
    .filter(x => { const k = x.n + "|" + x.s + "|" + x.d; return seen.has(k) ? false : seen.add(k); }));
  if(hi.length) set("deerHi", JSON.stringify(hi));
  if(g.name && !parse(get("deerName"), "")) set("deerName", JSON.stringify(String(g.name).slice(0, 16)));
  if(g.run && g.run.level && !parse(get("deerRun"), null))
    set("deerRun", JSON.stringify({level:+g.run.level || 1, total:+g.run.total || 0, strikes:+g.run.strikes || 0, t:+g.run.t || Date.now()}));
}
async function turnOff(){
  const code = get(CODE_KEY);
  if(!code) return "";
  if(!navigator.onLine) return "You need signal to delete the backup.";
  if(working) await working;
  drop(CODE_KEY);   // nothing new is saved from here on
  try{
    const r = await call(await keys(code), "DELETE");
    if(!r.ok) throw fail(r.status);
  }catch(e){ set(CODE_KEY, code); return why(e); }
  drop(SAVED_KEY); lastErr = ""; show(); render();
  return "";
}

// ---------- offline maps after a restore ----------
// The app's own download queue fetches them, one at a time. An area stays on the list until its download finishes,
// so a lost signal or a closed app picks it up next time the app opens. After three opens it's left alone (someone
// who keeps stopping it doesn't want it).
function tidyMaps(){
  const w = waiting(), done = savedAt();
  for(const k in w) if(done[k]) delete w[k];
  Object.keys(w).length ? set(MAPS_KEY, JSON.stringify(w)) : drop(MAPS_KEY);
}
const started = new Set();   // once per open: a download that failed or was stopped isn't started again by itself
async function fetchMaps(){
  tidyMaps();
  if(!navigator.onLine) return;
  for(const k of cleanMaps(Object.keys(waiting()))){
    if(started.has(k)) continue;
    started.add(k);
    const w = waiting(), tries = (w[k] || 0) + 1;
    if(tries > 3){ delete w[k]; set(MAPS_KEY, JSON.stringify(w)); continue; }
    if(await NSH.offRestore(k)){ w[k] = tries; set(MAPS_KEY, JSON.stringify(w)); }
    else started.delete(k);   // couldn't find out what there is to download: ask again when back online
  }
}
setTimeout(fetchMaps, 1500); setInterval(tidyMaps, 10000);
addEventListener("online", () => setTimeout(fetchMaps, 1000));

// ---------- the panel ----------
const sheet = NSH.sheet, esc = NSH.esc;
const open = () => sheet.dataset.mode === "backup" && !sheet.hidden;
function stateText(){
  const s = parse(get(SAVED_KEY), {}) || {};
  if(lastErr) return "Not saved yet. " + lastErr;
  if(!navigator.onLine) return "No signal. Changes are saved when you're back online.";
  if(!s.t) return "Saving…";
  return "Saved " + new Date(s.t).toLocaleString([], {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"}) + ". Changes save by themselves." +
    (trimmed ? " " + trimmed + " of your oldest tracks didn't fit." : "");
}
function show(){
  const txt = document.getElementById("backupTxt");
  if(txt) txt.textContent = get(CODE_KEY) ? "On" : "Not set up";
  const s = open() && sheet.querySelector("#bkState");
  if(s) s.textContent = stateText();
}
const restoreRow = '<div class="paddrow"><input type="text" id="bkIn" placeholder="SUN-…" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-label="Backup code"><button id="bkRestore">Restore</button></div>';
function render(){
  if(!open()) return;
  const code = get(CODE_KEY);
  sheet.innerHTML = '<h2>Backup code <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
    (code ?
      '<p class="note">Keep this code somewhere outside the app, like your Notes. <b>If you lose it, the backup is gone.</b> Nobody can get it back.</p>' +
      '<div class="code long" id="bkCode">' + esc(code) + '</div>' +
      '<div class="row"><button id="bkCopy" class="primary">Copy code</button>' + (navigator.share ? '<button id="bkShare">Share code</button>' : '') + '</div>' +
      '<p class="note" id="bkState" role="status"></p>' +
      '<p class="note">Anyone with this code can see your markers, tracks and party codes, so keep it to yourself. If two phones use it, the last change wins.</p>' +
      '<details class="phelp"><summary>Restore a different code</summary>' + restoreRow + '</details>' +
      '<div class="row"><button id="bkOff" class="danger">Turn off and delete backup</button></div>'
    :
      '<p class="note">Saves your party list, settings, markers, tracks and game scores, and which offline maps you have, so you can get them back on a new phone or after removing the app. No account needed. <b>If you lose the code, the backup is gone.</b></p>' +
      '<p class="note">To keep it small, a marker comes back as its spot and type (not a name you typed), a track as its line (no times or heights), and offline maps download again.</p>' +
      '<div class="row"><button id="bkMake" class="primary">Make a backup code</button></div>' +
      '<h3 class="psub">Already have one?</h3>' + restoreRow) +
    '<p class="note warn" id="bkMsg" role="alert" hidden></p>';
  const q = s => sheet.querySelector(s);
  const say = m => { const el = q("#bkMsg"); if(el){ el.textContent = m; el.hidden = !m; } };
  const run = async (b, label, fn) => {
    const was = b.textContent; b.disabled = true; b.textContent = label; say("");
    const m = await fn();
    if(b.isConnected){ b.disabled = false; b.textContent = was; }
    if(m) say(m);
  };
  q("#shClose").onclick = () => { sheet.hidden = true; sheet.dataset.mode = ""; };
  q("#bkRestore").onclick = e => run(e.target, "Looking…", () => restore(q("#bkIn").value));
  if(!code){ q("#bkMake").onclick = e => run(e.target, "Saving…", make); return; }
  show();
  q("#bkCopy").onclick = async e => {
    try{ await navigator.clipboard.writeText(code); e.target.textContent = "Copied"; }
    catch(err){ const r = document.createRange(); r.selectNodeContents(q("#bkCode")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); say("Press and hold the code to copy it."); }
  };
  if(q("#bkShare")) q("#bkShare").onclick = () => navigator.share({title:"Sunstone backup code", text:code}).catch(() => {});
  q("#bkOff").onclick = e => {
    const b = e.target;
    if(!b.dataset.sure){ b.dataset.sure = 1; b.textContent = "Tap again to delete"; setTimeout(() => { if(b.isConnected){ delete b.dataset.sure; b.textContent = "Turn off and delete backup"; } }, 4000); return; }
    run(b, "Deleting…", turnOff);
  };
}
document.getElementById("backupBtn").onclick = () => {
  document.getElementById("layClose").click();
  sheet.dataset.mode = "backup"; sheet.hidden = false;
  render(); sync();
};
show();
window.SunBackup = {restore};
})();
