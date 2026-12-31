// Backup code: the party list and settings, sealed on this phone with a long random code and kept on the app's own
// Cloudflare worker. No accounts. The worker gets an id, a write key (both worked out from the code) and ciphertext:
// never the code and never the key that opens it, so it can't read a backup and nobody can recover a lost code.
// Once a code exists, changes are saved by themselves. Markers, tracks, map downloads and game progress aren't in it.
(() => {
const CODE_KEY = "backupCode", SAVED_KEY = "backupSaved";
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // 32 letters and digits: no 0 or O, no 1 or I
// the settings that go in (party list and your name and icon are handled on their own below)
const SETTINGS = ["modes", "layers", "layersSet", "base", "provOn", "offlineSet", "huntWxWarn", "huntRadarKind"];
const enc = new TextEncoder();
const get = k => { try{ return localStorage.getItem(k); }catch(e){ return null; } };
const set = (k, v) => { try{ localStorage.setItem(k, v); return true; }catch(e){ return false; } };
const drop = k => { try{ localStorage.removeItem(k); }catch(e){} };
const parse = (s, d) => { try{ const v = JSON.parse(s); return v == null ? d : v; }catch(e){ return d; } };
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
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
    current:p.code || "", parties:list, settings};
}
// what counts as a change: not when a party was last used or the order of the list, so just opening the app
// on an old phone doesn't write over a newer backup
async function fingerprint(d){
  const s = JSON.stringify([d.me, d.current, d.parties.map(x => x.code + "\n" + x.name).sort(), SETTINGS.map(k => d.settings[k] || "")]);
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
async function upload(code, d){
  const k = await keys(code), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({name:"AES-GCM", iv}, k.key, enc.encode(JSON.stringify(d)));
  const r = await call(k, "POST", b64(iv) + "." + b64(ct));
  if(!r.ok) throw fail(r.status);
}
async function download(code){
  const k = await keys(code), r = await call(k, "GET");
  if(r.status === 404) return null;
  if(!r.ok) throw fail(r.status);
  const j = await r.json(), [iv, ct] = String(j.b || "").split(".");
  const d = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM", iv:unb64(iv)}, k.key, unb64(ct))));
  if(!d || d.v !== 1 || !d.me || !d.settings) throw new Error("unreadable");
  d.parties = cleanParties(d.parties); d.t = +j.t || 0;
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
  lines.push("• Your map and app settings");
  if(!confirm("Restore this backup?\n\n" + lines.join("\n") + "\n\nThe settings replace the ones on this phone. Save your offline maps again afterwards.")) return "";
  await apply(code, d);
  location.reload();
  return "";
}
async function apply(code, d){
  const h = await fingerprint(d);
  const mine = parse(get("party"), {}) || {};
  const p = Object.assign({code:"", dir:null, id:"", saved:null}, mine,
    {name:d.me.name || mine.name || "", av:+d.me.av || 0, spread:+d.me.spread || 15});
  if(!mine.code) p.share = d.me.share !== false;   // already in a party on this phone: leave sharing as it is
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

// ---------- the panel ----------
const sheet = NSH.sheet, esc = NSH.esc;
const open = () => sheet.dataset.mode === "backup" && !sheet.hidden;
function stateText(){
  const s = parse(get(SAVED_KEY), {}) || {};
  if(lastErr) return "Not saved yet. " + lastErr;
  if(!navigator.onLine) return "No signal. Changes are saved when you're back online.";
  if(!s.t) return "Saving…";
  return "Saved " + new Date(s.t).toLocaleString([], {month:"short", day:"numeric", hour:"numeric", minute:"2-digit"}) + ". Changes save by themselves.";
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
      '<p class="note">Anyone with this code can see your party codes, so keep it to yourself. If two phones use it, the last change wins.</p>' +
      '<details class="phelp"><summary>Restore a different code</summary>' + restoreRow + '</details>' +
      '<div class="row"><button id="bkOff" class="danger">Turn off and delete backup</button></div>'
    :
      '<p class="note">Saves your party list and settings, so you can get them back on a new phone or after removing the app. No account needed. <b>If you lose the code, the backup is gone.</b></p>' +
      '<p class="note">Markers, tracks, offline maps and game scores aren\'t included.</p>' +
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
