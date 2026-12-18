// NS Hunting: extra hunting tools, kept out of app.js (which it reads through the NSH object app.js leaves behind).
//   Legal shooting hours and today's open seasons (Nova Scotia), with a harvest-report reminder after a deer-down marker.
//   Measure (distance and area), Where am I (emergency card) and party check-in times, tracks and GPX.
// Everything here works on the phone with no signal unless it says otherwise.
(() => {
"use strict";
const {map, sheet, esc} = NSH;
const H = window.NSHunt = {};   // shared with the later parts of this file

// ---------- Where the Nova Scotia rules apply ----------
// Inside a deer management zone (or its box, for spots right at the shore) counts as Nova Scotia; before the zones
// have loaded, a rough outline of the province (leaving out New Brunswick and PEI) stands in.
function inNS(lat, lng){
  if(typeof deerZoneAt === "function" && deerZoneAt(lat, lng)) return true;
  if(lat < 43.3 || lat > 47.1 || lng < -66.5 || lng > -59.6) return false;
  if(lat > 46.0 && lng < -61.9) return false;          // PEI and the Gulf
  if(lng < -64.25 && lat > 45.75) return false;        // New Brunswick (Sackville, Moncton)
  if(lng < -63.75 && lat > 46.0) return false;          // New Brunswick (Northumberland shore)
  if(lng < -65.0 && lat > 45.05) return false;          // Bay of Fundy's NB shore
  return true;
}
H.inNS = inNS;

// ---------- Clock helpers ----------
const DAY = 864e5;
const hm = ms => new Date(ms).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"});
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const when = (ms, now) => (sameDay(ms, now) ? "" : sameDay(ms, now + DAY) ? "tomorrow " : new Date(ms).toLocaleDateString([], {weekday:"short"}) + " ") + hm(ms);
const span = ms => { const m = Math.max(0, Math.round(ms / 60000)); return m >= 1440 ? Math.floor(m / 1440) + "d " + Math.floor(m % 1440 / 60) + "h" : m >= 60 ? Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m" : m + "m"; };
const dayName = ms => new Date(ms).toLocaleDateString([], {weekday:"long", month:"long", day:"numeric"});
H.hm = hm; H.span = span; H.when = when;

// ---------- Legal shooting hours (Nova Scotia) ----------
// NS General Wildlife Regulations: no firearm, crossbow or bow may be discharged from half an hour after sunset to
// half an hour before sunrise. Sunday hunting is allowed from the Sunday after October 1 to the last Sunday in
// December. Firearms in the woods must be cased from one hour after sunset to one hour before sunrise.
// (2026 Hunting and Fur Harvesting Summary of Regulations; its own sun table is approximate, and so is this.)
const HALF = 30 * 60000, HOUR = 60 * 60000;
function legalDay(ms, lat, lng){
  const t = sunTimes(ms, lat, lng);
  return t ? {rise:t.rise, set:t.set, start:t.rise - HALF, end:t.set + HALF, caseFrom:t.set + HOUR, caseTo:t.rise - HOUR} : null;
}
// Sunday hunting window for the year of the given date
function sundayOpen(ms){
  const d = new Date(ms);
  if(d.getDay() !== 0) return true;
  const y = d.getFullYear();
  const first = new Date(y, 9, 2); while(first.getDay() !== 0) first.setDate(first.getDate() + 1);    // the Sunday after Oct 1
  const lastSun = new Date(y, 11, 31); while(lastSun.getDay() !== 0) lastSun.setDate(lastSun.getDate() - 1);
  const day = new Date(y, d.getMonth(), d.getDate());
  return day >= first && day <= lastSun;
}
H.sundayOpen = sundayOpen;
// the next legal start after now, skipping Sundays when hunting is closed
function nextStart(now, lat, lng){
  for(let i = 0; i < 8; i++){
    const w = legalDay(now + i * DAY, lat, lng);
    if(w && w.start > now && sundayOpen(w.start)) return w.start;
  }
  return null;
}
// Fills in the sun chip. Returns false outside Nova Scotia (app.js then shows plain sunrise / sunset).
window.legalChip = function(c){
  const chip = NSH.sunChip;
  if(!chip || !inNS(c[0], c[1])) return false;
  const now = Date.now(), w = legalDay(now, c[0], c[1]);
  if(!w) return false;
  let txt, warn = false;
  if(!sundayOpen(now)){
    const n = nextStart(now, c[0], c[1]);
    txt = "No hunting on Sundays now" + (n ? " · legal from " + when(n, now) : "");
  } else if(now < w.start){
    txt = "Legal shooting from " + hm(w.start) + " · in " + span(w.start - now);
  } else if(now < w.end){
    txt = "Legal shooting ends " + hm(w.end) + " · in " + span(w.end - now);
    warn = w.end - now <= HALF;
  } else {
    const n = nextStart(now, c[0], c[1]);
    txt = "No shooting now" + (n ? " · legal from " + when(n, now) + " (in " + span(n - now) + ")" : "");
  }
  chip.textContent = "☀ " + txt;
  chip.classList.toggle("warnchip", warn);
  chip.hidden = false;
  return true;
};
NSH.sunChip.setAttribute("role", "button");
NSH.sunChip.title = "Today's legal hours and open seasons";
NSH.sunChip.onclick = () => openToday();

// ---------- Seasons (Nova Scotia, from the Province's summary booklet) ----------
// Typed in from the 2026 Hunting and Fur Harvesting Summary of Regulations (checked 2026-12-18). Update each year:
// change the dates, CHECKED and VALID_TO. Dates run from the start of the first day to the end of the last.
const BOOKLET = "https://novascotia.ca/natr/hunt/pdf/Hunting-and-Furharvesting-Summary-of-Regulations.pdf";
const HUNTNS = "https://huntns.ca/";
const CHECKED = "December 18, 2026", BOOK_YEAR = "2026";
const VALID_TO = new Date(2027, 7, 31).getTime();   // after this, the card asks for next year's booklet
const SEASONS = [
  {sp:"Deer: bow and muzzleloader", from:"2026-09-14", to:"2026-12-12", note:"Bow only Sep 14 to 26. Limit 1 deer a year."},
  {sp:"Deer: youth (12 to 17, with a certified adult)", from:"2026-10-16", to:"2026-10-24"},
  {sp:"Deer: general (rifle and shotgun)", from:"2026-10-30", to:"2026-12-12", note:"Limit 1 deer a year."},
  {sp:"Black bear: hunting", from:"2026-09-14", to:"2026-12-05", note:"Limit 1.", cb:"In Moose Management Zones 2, 3 and 4, no rifles, shotguns or muzzleloaders for bear Sep 14 to Oct 11."},
  {sp:"Black bear: snaring", from:"2026-10-01", to:"2026-12-05", note:"Limit 2."},
  {sp:"Ruffed grouse", from:"2026-10-01", to:"2026-12-31", note:"5 a day, 10 in possession. Small game stamp needed."},
  {sp:"Pheasant (cocks only)", from:"2026-10-01", to:"2026-12-15", note:"Annapolis, Kings and Hants counties: Nov 1 to Dec 15, 2 a day."},
  {sp:"Snowshoe hare: hunting", from:"2026-11-01", to:"2027-02-27", note:"No dogs Nov 1 to 15. No limit."},
  {sp:"Snowshoe hare: snaring", from:"2026-11-01", to:"2027-02-28"},
  {sp:"Coyote: hunting", from:"2026-01-01", to:"2026-12-31", note:"No limit."}
];
const EITHER_SEX = [101, 102, 105, 107, 109];          // either sex, no antlerless stamp needed
const STAMP_ZONES = [103, 104, 106, 108, 110, 111, 112];
const day0 = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).getTime(); };
const day1 = s => day0(s) + DAY - 1;
const short = s => new Date(day0(s)).toLocaleDateString([], {month:"short", day:"numeric"});
const onCapeBreton = (lat, lng) => lng > -61.55 && lat > 45.55;

function seasonsAt(now){
  const open = [], soon = [], shut = [];
  for(const s of SEASONS){
    const a = day0(s.from), b = day1(s.to);
    if(now >= a && now <= b) open.push(s);
    else if(now < a) soon.push(s);
    else shut.push(s);
  }
  soon.sort((x, y) => day0(x.from) - day0(y.from));
  return {open, soon, shut};
}
H.seasonsAt = seasonsAt;

// ---------- Today card ----------
function where(){
  const l = NSH.last;
  if(l) return {c:l, label:"at your spot"};
  const m = map.getCenter();
  return {c:[m.lat, m.lng], label:"at the middle of the map"};
}
function openToday(){
  if(typeof setPanel === "function") setPanel("");
  const {c, label} = where(), now = Date.now();
  sheet.dataset.mode = "today"; sheet.hidden = false;
  const ns = inNS(c[0], c[1]), w = legalDay(now, c[0], c[1]);
  let h = '<h2>Today ' + esc(label) + ' <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>';
  h += '<p class="note">' + esc(dayName(now)) + '</p>';
  if(!ns){
    h += w ? '<p>Sunrise ' + hm(w.rise) + ' · sunset ' + hm(w.set) + '</p>' : '';
    h += '<p class="note">This spot is outside Nova Scotia, so the card has no season dates or legal hours for it. Check the local hunting rules.</p>';
  } else {
    if(w){
      h += '<h3 class="psub">Legal shooting hours</h3>';
      h += '<p class="big">' + hm(w.start) + ' to ' + hm(w.end) + '</p>';
      h += '<p class="note">Half an hour before sunrise (' + hm(w.rise) + ') to half an hour after sunset (' + hm(w.set) + '). Guns in the woods must be cased from ' + hm(w.caseFrom) + ' tonight until ' + hm(legalDay(now + DAY, c[0], c[1]).caseTo) + ' tomorrow. Sun times are worked out on the phone and are approximate, like the booklet\u2019s own table.</p>';
      if(!sundayOpen(now)) h += '<p class="warnnote">No hunting on Sundays at this time of year. Sunday hunting runs from the Sunday after October 1 to the last Sunday in December.</p>';
      else if(new Date(now).getDay() === 0) h += '<p class="note">Sunday hunting is open today (Sunday after October 1 to the last Sunday in December).</p>';
    }
    const z = typeof deerZoneAt === "function" ? deerZoneAt(c[0], c[1]) : null;
    if(now > VALID_TO){
      h += '<h3 class="psub">Seasons</h3><p class="warnnote">The season dates in the app are for ' + BOOK_YEAR + '. Check this year\u2019s booklet.</p>';
    } else {
      const {open, soon} = seasonsAt(now);
      const cb = onCapeBreton(c[0], c[1]);
      const row = (s, txt) => '<li><span class="nm">' + esc(s.sp) + '<small>' + esc(txt) + (s.note ? ' ' + esc(s.note) : '') + (cb && s.cb ? ' ' + esc(s.cb) : '') + '</small></span></li>';
      h += '<h3 class="psub">Open today</h3>';
      h += open.length ? '<ul class="plist">' + open.map(s => row(s, "Until " + short(s.to) + ".")).join("") + '</ul>' : '<p class="note">None of the seasons in the app are open today.</p>';
      if(soon.length) h += '<h3 class="psub">Coming up</h3><ul class="plist">' + soon.slice(0, 4).map(s => row(s, short(s.from) + " to " + short(s.to) + ".")).join("") + '</ul>';
      if(cb) h += '<p class="note">No moose hunt in Cape Breton in ' + BOOK_YEAR + '.</p>';
    }
    if(z){
      h += '<h3 class="psub">Deer zone ' + Number(z) + '</h3>';
      h += EITHER_SEX.includes(Number(z)) ? '<p class="note">Either sex: antlered or antlerless deer, no antlerless stamp needed.</p>'
        : STAMP_ZONES.includes(Number(z)) ? '<p class="note">Antlered deer only, unless you hold an antlerless deer stamp for zone ' + Number(z) + '.</p>' : '';
    }
    h += '<h3 class="psub">Got a deer?</h3><p class="note">Report it on HuntNS within 24 hours (or within 24 hours of leaving camp), or at a registration station. Write the confirmation number on your tag.</p>' +
      '<div class="row"><a class="btnlink" href="' + HUNTNS + '" target="_blank" rel="noopener">Open HuntNS.ca</a></div>';
    h += '<p class="credits">Dates and rules typed in from the Province\u2019s ' + BOOK_YEAR + ' Hunting and Fur Harvesting Summary of Regulations, checked ' + CHECKED + '. The booklet is a summary, not the law, and seasons can change. <a href="' + BOOKLET + '" target="_blank" rel="noopener">Read the booklet</a>.</p>';
  }
  sheet.innerHTML = h;
  sheet.querySelector("#shClose").onclick = closeSheet;
}
H.openToday = openToday;

// ---------- Harvest report reminder ----------
// After a "Shot / deer down" marker in Nova Scotia, a reminder stays on screen until the 24 hours are up,
// or until it's marked as reported. Kept on the phone so it survives closing the app.
const REP_KEY = "huntReport";
let repEl = null;
function repGet(){ try{ return JSON.parse(localStorage.getItem(REP_KEY) || "null"); }catch(e){ return null; } }
function repSet(v){ try{ v ? localStorage.setItem(REP_KEY, JSON.stringify(v)) : localStorage.removeItem(REP_KEY); }catch(e){} repShow(); }
function repShow(){
  const r = repGet(), now = Date.now();
  if(!r || now > r.t + DAY + 6 * HOUR){ if(r) repSet(null); if(repEl){ repEl.remove(); repEl = null; } return; }
  if(!repEl){
    repEl = document.createElement("div"); repEl.className = "alert rep"; repEl.setAttribute("role", "button");
    repEl.innerHTML = '<b></b><small></small><button class="ax" aria-label="Dismiss">×</button>';
    repEl.querySelector(".ax").onclick = ev => { ev.stopPropagation(); repSet(null); };
    repEl.onclick = openReport;
    NSH.alertBox.prepend(repEl);
  }
  const due = r.t + DAY;
  repEl.querySelector("b").textContent = "Report your deer on HuntNS";
  repEl.querySelector("small").textContent = now < due ? "Due by " + when(due, now) + " (in " + span(due - now) + "). Tap for the link." : "The 24 hours ran out at " + when(due, now) + ". Report it as soon as you can.";
}
function openReport(){
  const r = repGet(); if(!r) return;
  if(typeof setPanel === "function") setPanel("");
  sheet.dataset.mode = "report"; sheet.hidden = false;
  sheet.innerHTML = '<h2>Report your deer <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
    '<p class="note">Nova Scotia asks for the deer hunting report within 24 hours of the kill (or within 24 hours of leaving camp). Write the confirmation number on your tag and licence.</p>' +
    '<p>Due by ' + esc(when(r.t + DAY, Date.now())) + '</p>' +
    '<div class="row"><a class="btnlink primary" href="' + HUNTNS + '" target="_blank" rel="noopener">Open HuntNS.ca</a></div>' +
    '<div class="row"><button id="repDone">I\u2019ve reported it</button><button id="repNo">Not a deer</button></div>';
  sheet.querySelector("#shClose").onclick = closeSheet;
  sheet.querySelector("#repDone").onclick = () => { repSet(null); closeSheet(); };
  sheet.querySelector("#repNo").onclick = () => { repSet(null); closeSheet(); };
}
window.huntMarkerAdded = m => {
  if(m.icon === "🎯" && inNS(m.lat, m.lng)) repSet({t:Date.now(), id:m.id});
};
repShow(); setInterval(repShow, 60000);

// ---------- Tools tab ----------
// Each tool adds itself to this list; the Tools tab shows them in order.
const tools = H.tools = [];
H.addTool = t => tools.push(t);
H.addTool({id:"today", ic:"📅", t:"Today: legal hours and seasons", d:"Shooting hours, what's open, your deer zone", run:openToday});
function openTools(){
  if(typeof setPanel === "function") setPanel("");
  if(!sheet.hidden && sheet.dataset.mode === "tools"){ closeSheet(); return; }
  sheet.dataset.mode = "tools"; sheet.hidden = false;
  sheet.innerHTML = '<h2>Tools <button id="shClose" class="xbtn" aria-label="Close">×</button></h2><ul class="mlist tools">' +
    tools.map(t => '<li><button class="toolbtn" data-t="' + esc(t.id) + '"><span class="ic">' + (t.ic || "") + '</span><span class="nm">' + esc(t.t) + '<small>' + esc(typeof t.d === "function" ? t.d() : t.d) + '</small></span></button></li>').join("") + '</ul>';
  sheet.querySelector("#shClose").onclick = closeSheet;
  sheet.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { const t = tools.find(x => x.id === b.dataset.t); if(t) t.run(); });
}
H.openTools = openTools;
const tb = document.getElementById("toolsBtn");
if(tb) tb.onclick = openTools;

// ---------- Small shared bits ----------
async function copyText(t){
  try{ if(navigator.clipboard && window.isSecureContext){ await navigator.clipboard.writeText(t); return true; } }catch(e){}
  try{
    const ta = document.createElement("textarea");
    ta.value = t; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
    document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, t.length);
    const ok = document.execCommand("copy"); ta.remove(); if(ok) return true;
  }catch(e){}
  return false;
}
H.copyText = copyText;
// a bar under the status box for a tool that runs while you use the map (measuring, recording a track)
function toolBar(cls){
  const el = document.createElement("div");
  el.className = "nav hbar " + (cls || "");
  document.querySelector(".bar").appendChild(el);
  return el;
}
H.toolBar = toolBar;
const fmtLen = m => m < 1000 ? Math.round(m) + " m (" + Math.round(m * 1.0936) + " yd)" : (m / 1000).toFixed(m < 10000 ? 2 : 1) + " km (" + (m / 1609.344).toFixed(m < 16093 ? 2 : 1) + " mi)";
const fmtArea = a => (a < 10000 ? Math.round(a) + " m²" : (a / 10000).toFixed(a < 1e6 ? 2 : 1) + " ha") + " (" + (a / 4046.856).toFixed(a < 40469 ? 2 : 1) + " acres)";
H.fmtLen = fmtLen;
// area of a small polygon on the earth (square metres), by the spherical excess formula
function areaM2(pts){
  if(pts.length < 3) return 0;
  const R = 6371008.8, r = Math.PI / 180;
  let s = 0;
  for(let i = 0; i < pts.length; i++){
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += (b[1] - a[1]) * r * (2 + Math.sin(a[0] * r) + Math.sin(b[0] * r));
  }
  return Math.abs(s * R * R / 2);
}
H.areaM2 = areaM2;
const pathLen = pts => { let d = 0; for(let i = 1; i < pts.length; i++) d += distM(pts[i - 1], pts[i]); return d; };
H.pathLen = pathLen;

// ---------- Measure: distance and area ----------
// Tap points on the map; the bar shows the length of the line and, with three or more points, the area inside.
let meas = null;
function measureStart(){
  closeSheet(); if(typeof setPanel === "function") setPanel("");
  if(meas) return;
  meas = {pts:[], grp:L.layerGroup().addTo(map), bar:toolBar("measbar")};
  meas.line = L.polyline([], {color:"#f59e0b", weight:4, interactive:false}).addTo(meas.grp);
  meas.shape = L.polygon([], {color:"#f59e0b", weight:0, fillOpacity:.18, interactive:false}).addTo(meas.grp);
  meas.close = L.polyline([], {color:"#f59e0b", weight:2, dashArray:"6 6", interactive:false}).addTo(meas.grp);
  measureDraw();
}
function measureDraw(){
  const m = meas; if(!m) return;
  const p = m.pts;
  m.line.setLatLngs(p); m.shape.setLatLngs(p.length >= 3 ? p : []); m.close.setLatLngs(p.length >= 3 ? [p[p.length - 1], p[0]] : []);
  if(m.dots) m.dots.forEach(d => m.grp.removeLayer(d));
  m.dots = p.map(q => L.circleMarker(q, {radius:5, color:"#fff", weight:2, fillColor:"#f59e0b", fillOpacity:1, interactive:false}).addTo(m.grp));
  const len = pathLen(p), ar = areaM2(p);
  const head = p.length < 2 ? "Tap the map to measure" : fmtLen(len);
  const sub = p.length < 2 ? (p.length ? "Tap a second point" : "Each tap adds a point. Three or more points also give the area.")
    : p.length >= 3 ? "Area " + fmtArea(ar) + " · around it " + fmtLen(len + distM(p[p.length - 1], p[0])) : "Last leg " + fmtLen(distM(p[p.length - 2], p[p.length - 1]));
  m.bar.innerHTML = '<div class="info"><b></b><small></small></div><div class="hbtns">' +
    (NSH.last ? '<button data-a="me" title="Add your GPS spot">+ Me</button>' : '') +
    '<button data-a="undo"' + (p.length ? '' : ' disabled') + '>Undo</button><button data-a="done">Done</button></div>';
  m.bar.querySelector("b").textContent = head; m.bar.querySelector("small").textContent = sub;
  m.bar.querySelectorAll("[data-a]").forEach(b => b.onclick = () => {
    if(b.dataset.a === "me" && NSH.last) m.pts.push(NSH.last.slice());
    if(b.dataset.a === "undo") m.pts.pop();
    if(b.dataset.a === "done"){ measureStop(); return; }
    measureDraw();
  });
}
function measureStop(){ if(!meas) return; map.removeLayer(meas.grp); meas.bar.remove(); meas = null; }
H.onMapClick = e => {
  if(!meas) return false;
  closeSheet();
  meas.pts.push([e.latlng.lat, e.latlng.lng]); measureDraw();
  return true;
};

// ---------- Where am I: emergency card ----------
// Your position in the forms search and rescue and 911 ask for, ready to copy or text. Works with no signal
// (the text waits in your messages app until it can send).
function toUTM(lat, lng){
  // WGS84 / NAD83 (the same to a metre or two here), standard transverse Mercator series
  const zone = Math.floor((lng + 180) / 6) + 1, a = 6378137, f = 1 / 298.257223563, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2), r = Math.PI / 180;
  const phi = lat * r, lam = lng * r, lam0 = ((zone - 1) * 6 - 180 + 3) * r;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2, A = Math.cos(phi) * (lam - lam0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
  const E = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let Nn = k0 * (M + N * Math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  if(lat < 0) Nn += 10000000;
  const band = "CDEFGHJKLMNPQRSTUVWXX"[Math.floor((lat + 80) / 8)] || "";
  return {zone, band, e:Math.round(E), n:Math.round(Nn)};
}
H.toUTM = toUTM;
const dms = (v, pos, neg) => { const s = v < 0 ? neg : pos; v = Math.abs(v); const d = Math.floor(v), m = Math.floor((v - d) * 60), sec = ((v - d) * 60 - m) * 60;
  return d + "°" + String(m).padStart(2, "0") + "′" + sec.toFixed(1).padStart(4, "0") + "″" + s; };
const grp3 = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
function posText(lat, lng){
  const u = toUTM(lat, lng);
  return {dec: lat.toFixed(5) + ", " + lng.toFixed(5), dms: dms(lat, "N", "S") + " " + dms(lng, "E", "W"),
    utm: u.zone + u.band + " " + grp3(u.e) + " E " + grp3(u.n) + " N", utmPlain: u.zone + u.band + " " + u.e + "E " + u.n + "N"};
}
H.posText = posText;
function openSOS(){
  if(typeof setPanel === "function") setPanel("");
  sheet.dataset.mode = "sos"; sheet.hidden = false;
  const now = Date.now(), f = NSH.lastFix, gps = NSH.last && f && now - f.t < 10 * 60000;
  const c = gps ? NSH.last : (() => { const m = map.getCenter(); return [m.lat, m.lng]; })();
  const p = posText(c[0], c[1]);
  const acc = gps && f.acc != null ? "within about " + Math.round(f.acc) + " m" : "";
  const msg = "I need help. My location: " + p.dec + (gps ? " (" + (acc ? acc + ", " : "") + "GPS at " + hm(f.t) + ")" : " (map spot, not GPS)") +
    ". UTM " + p.utmPlain + ". Map: https://www.openstreetmap.org/?mlat=" + c[0].toFixed(5) + "&mlon=" + c[1].toFixed(5) + "#map=16/" + c[0].toFixed(5) + "/" + c[1].toFixed(5);
  let h = '<h2>Where am I <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>';
  h += gps ? '<p class="note">Your GPS spot from ' + esc(hm(f.t)) + (acc ? ', ' + esc(acc) : '') + '.</p>'
    : '<p class="warnnote">No recent GPS fix, so this is the middle of the map, not where you are. Tap Find me and open this again.</p>';
  h += '<div class="sosrow"><span><small>Latitude, longitude</small><b>' + esc(p.dec) + '</b></span><button class="cpy" data-copy="' + esc(p.dec) + '" aria-label="Copy">⧉</button></div>';
  h += '<div class="sosrow"><span><small>Degrees, minutes, seconds</small><b>' + esc(p.dms) + '</b></span><button class="cpy" data-copy="' + esc(p.dms) + '" aria-label="Copy">⧉</button></div>';
  h += '<div class="sosrow"><span><small>UTM (NAD83)</small><b>' + esc(p.utm) + '</b></span><button class="cpy" data-copy="' + esc(p.utmPlain) + '" aria-label="Copy">⧉</button></div>';
  h += '<div class="row"><a class="btnlink primary" href="tel:911">Call 911</a><a class="btnlink" id="sosText" href="sms:?&body=' + encodeURIComponent(msg) + '">Text my location</a></div>';
  h += '<div class="row"><button id="sosCopy">Copy the whole message</button></div>';
  h += '<p class="note">In an emergency call 911; they reach ground search and rescue. The text opens your messages app with your spot filled in, for you to pick who gets it.</p>';
  h += checkinHtml();
  sheet.innerHTML = h;
  sheet.querySelector("#shClose").onclick = closeSheet;
  sheet.querySelectorAll("[data-copy]").forEach(b => b.onclick = async () => { const ok = await copyText(b.dataset.copy); b.textContent = ok ? "✓" : "!"; setTimeout(() => b.textContent = "⧉", 1500); });
  sheet.querySelector("#sosCopy").onclick = async ev => { const ok = await copyText(msg); ev.target.textContent = ok ? "Copied" : "Couldn't copy"; };
  wireCheckin();
}
H.openSOS = openSOS;

// ---------- Check-in: "back by" time, and an alert to the party when someone is overdue ----------
// You set the time you'll be back; your party's phones keep it, and if you haven't tapped "I'm back" by then,
// their app shows that you're overdue, with the spot you sent. It travels over the party's encrypted channel.
// There's no push notification: their phones show it while the app is open, or when they next open it
// (the relay keeps messages about 12 hours).
const CI_KEY = "huntCheckin", DUE_KEY = "huntDue";
const ciGet = () => { try{ return JSON.parse(localStorage.getItem(CI_KEY) || "null"); }catch(e){ return null; } };
const ciSet = v => { try{ v ? localStorage.setItem(CI_KEY, JSON.stringify(v)) : localStorage.removeItem(CI_KEY); }catch(e){} };
const dueGet = () => { try{ return JSON.parse(localStorage.getItem(DUE_KEY) || "{}"); }catch(e){ return {}; } };
const dueSave = d => { try{ localStorage.setItem(DUE_KEY, JSON.stringify(d)); }catch(e){} };
const pHunt = () => typeof party !== "undefined" && party.hunt && party.inParty() ? party.hunt : null;
function checkinHtml(){
  const ci = ciGet(), now = Date.now();
  let h = '<h3 class="psub">Check-in with your party</h3>';
  if(!pHunt()) return h + '<p class="note">Join a hunting party (Party tab) to tell them when you\u2019ll be back. If you\u2019re not back by then, their app tells them you\u2019re overdue.</p>';
  if(ci && ci.due > now - DAY){
    h += '<p class="note">Your party expects you back by <b>' + esc(when(ci.due, now)) + '</b>' + (ci.sent ? '' : ' (not sent yet: no signal)') + '.</p>';
    h += '<div class="row"><button id="ciBack" class="primary">I\u2019m back</button><button id="ciMore">Change the time</button></div>';
  }
  const def = new Date(ci && ci.due > now ? ci.due : now + 4 * HOUR); def.setMinutes(Math.ceil(def.getMinutes() / 15) * 15, 0, 0);
  h += '<div class="row ciset"' + (ci && ci.due > now - DAY ? ' hidden' : '') + '><label class="cilbl">Back by <input type="time" id="ciTime" value="' +
    String(def.getHours()).padStart(2, "0") + ':' + String(def.getMinutes()).padStart(2, "0") + '"></label><button id="ciSend" class="primary">Tell my party</button></div>';
  h += '<p class="note">Your party sees you as overdue if you haven\u2019t tapped I\u2019m back by then, with the spot you sent. Their app shows it while it\u2019s open, or the next time they open it.</p>';
  return h;
}
function wireCheckin(){
  const q = s => sheet.querySelector(s);
  if(q("#ciMore")) q("#ciMore").onclick = () => { q(".ciset").hidden = false; q("#ciMore").hidden = true; };
  if(q("#ciBack")) q("#ciBack").onclick = async () => { const ci = ciGet(); ciSet(null); dueAlerts(); openSOS();
    if(ci) sendCI({x:"back", ref:ci.ref}); };
  if(q("#ciSend")) q("#ciSend").onclick = () => {
    const v = q("#ciTime").value; if(!v) return;
    const [hh, mm] = v.split(":").map(Number), d = new Date(); d.setHours(hh, mm, 0, 0);
    if(d.getTime() < Date.now() - 5 * 60000) d.setDate(d.getDate() + 1);   // a time earlier than now means tomorrow
    const ci = {due:d.getTime(), ref:Math.random().toString(36).slice(2, 10), sent:false};
    ciSet(ci); sendDue(); dueAlerts(); openSOS();
  };
}
async function sendCI(o){ const h = pHunt(); if(!h) return false; try{ await h.send(o); return true; }catch(e){ return false; } }
// (re)sends your back-by time with your latest spot; again whenever the app comes back online, so phones that
// were off for more than the relay's 12 hours still get it
async function sendDue(){
  const ci = ciGet(); if(!ci || Date.now() > ci.due + DAY) return;
  const c = NSH.last, f = NSH.lastFix;
  const ok = await sendCI({x:"due", due:ci.due, ref:ci.ref, pos: c ? {lat:+c[0].toFixed(5), lng:+c[1].toFixed(5), acc: f && f.acc != null ? Math.round(f.acc) : null, at: f ? f.t : Date.now()} : null});
  const cur = ciGet(); if(ok && cur && cur.ref === ci.ref && !cur.sent){ cur.sent = true; ciSet(cur); }
}
addEventListener("online", () => setTimeout(sendDue, 3000));
setInterval(() => { const ci = ciGet(); if(ci && (!ci.sent || Date.now() - (ci.last || 0) > 2 * HOUR)){ ci.last = Date.now(); ciSet(ci); sendDue(); } }, 10 * 60000);
if(typeof party !== "undefined" && party.hunt) party.hunt.hook(m => {
  const code = party.hunt.me().code, d = dueGet(), k = code + "|" + m.id;
  if(m.x === "due" && typeof m.due === "number"){
    const pos = m.pos && typeof m.pos.lat === "number" && typeof m.pos.lng === "number" ? {lat:m.pos.lat, lng:m.pos.lng, acc: typeof m.pos.acc === "number" ? m.pos.acc : null, at: typeof m.pos.at === "number" ? m.pos.at : m.t} : null;
    const cur = d[k];
    if(cur && cur.t >= m.t) return;
    d[k] = {n:String(m.n || "Someone").slice(0, 30), due:m.due, ref:String(m.ref || ""), pos, t:m.t, seen:false};
  } else if(m.x === "back"){
    if(d[k] && (!m.ref || d[k].ref === m.ref)) delete d[k]; else return;
  } else return;
  dueSave(d); dueAlerts();
});
// the alerts: someone in your party overdue, or your own back-by time passed
let dueEls = {};
function dueAlerts(){
  const now = Date.now(), d = dueGet(), want = {};
  for(const k in d){ if(now > d[k].due + 2 * DAY){ delete d[k]; dueSave(d); continue; } if(now >= d[k].due && !d[k].ok) want[k] = d[k]; }
  const ci = ciGet();
  if(ci && now >= ci.due && now < ci.due + DAY) want._me = ci;
  for(const k in dueEls) if(!want[k]){ dueEls[k].remove(); delete dueEls[k]; }
  for(const k in want){
    let el = dueEls[k];
    if(!el){
      el = dueEls[k] = document.createElement("div"); el.className = "alert"; el.setAttribute("role", "button");
      el.innerHTML = '<b></b><small></small>';
      el.onclick = () => k === "_me" ? openSOS() : openOverdue(k);
      NSH.alertBox.prepend(el);
    }
    const x = want[k];
    if(k === "_me"){
      el.querySelector("b").textContent = "You were due back at " + when(x.due, now);
      el.querySelector("small").textContent = "Your party may think you\u2019re overdue. Tap to send I\u2019m back or a new time.";
    } else {
      el.querySelector("b").textContent = x.n + " is overdue";
      el.querySelector("small").textContent = "Said back by " + when(x.due, now) + " (" + span(now - x.due) + " ago). Tap for their last spot.";
    }
  }
}
function openOverdue(k){
  const x = dueGet()[k]; if(!x) return;
  if(typeof setPanel === "function") setPanel("");
  sheet.dataset.mode = "overdue"; sheet.hidden = false;
  const now = Date.now();
  let h = '<h2>' + esc(x.n) + ' is overdue <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
    '<p class="note">They said they\u2019d be back by ' + esc(when(x.due, now)) + ' and haven\u2019t checked in since. Try calling or texting them first. If you can\u2019t reach them and you\u2019re worried, call 911.</p>';
  if(x.pos){
    const p = posText(x.pos.lat, x.pos.lng);
    h += '<p class="note">The spot they sent with their back-by time, ' + esc(when(x.pos.at, now)) + (x.pos.acc != null ? ', within about ' + x.pos.acc + ' m' : '') + '. The Party map may have a newer one.</p>' +
      '<div class="sosrow"><span><small>Latitude, longitude</small><b>' + esc(p.dec) + '</b></span><button class="cpy" data-copy="' + esc(p.dec) + '" aria-label="Copy">⧉</button></div>' +
      '<div class="sosrow"><span><small>UTM (NAD83)</small><b>' + esc(p.utm) + '</b></span><button class="cpy" data-copy="' + esc(p.utmPlain) + '" aria-label="Copy">⧉</button></div>' +
      '<div class="row"><button id="odShow">Show on the map</button></div>';
  } else h += '<p class="note">Their phone had no GPS spot when they sent it. Check the Party map for their last spot.</p>';
  h += '<div class="row"><a class="btnlink primary" href="tel:911">Call 911</a><button id="odOk">They\u2019re OK</button></div>';
  sheet.innerHTML = h;
  sheet.querySelector("#shClose").onclick = closeSheet;
  sheet.querySelectorAll("[data-copy]").forEach(b => b.onclick = async () => { const ok = await copyText(b.dataset.copy); b.textContent = ok ? "✓" : "!"; setTimeout(() => b.textContent = "⧉", 1500); });
  if(x.pos) sheet.querySelector("#odShow").onclick = () => { closeSheet(); if(typeof setFollow === "function") setFollow(false); map.setView([x.pos.lat, x.pos.lng], Math.max(map.getZoom(), 15));
    L.popup().setLatLng([x.pos.lat, x.pos.lng]).setContent(esc(x.n) + "\u2019s spot, " + esc(when(x.pos.at, Date.now()))).openOn(map); };
  sheet.querySelector("#odOk").onclick = () => { const d = dueGet(); if(d[k]){ d[k].ok = true; dueSave(d); } dueAlerts(); closeSheet(); };
}
dueAlerts(); setInterval(dueAlerts, 30000);

H.addTool({id:"sos", ic:"🆘", t:"Where am I (emergency)", d:"Your spot as lat/long and UTM to copy or text, call 911, check-in time for your party", run:openSOS});
H.addTool({id:"measure", ic:"📏", t:"Measure", d:"Distance and area: tap points on the map", run:measureStart});

// ---------- Tracks: record where you walk, and GPX in and out ----------
// Recording keeps a point every 10 m or so while the app is open (phones stop GPS when it's in the background,
// so the line skips that part). Tracks and markers go out as GPX 1.1 for Garmin, onX, Gaia and the rest,
// and GPX files come in as tracks and markers. All kept on this phone.
const TR_KEY = "huntTracks", REC_KEY = "huntTrackRec";
const trLoad = () => { try{ return JSON.parse(localStorage.getItem(TR_KEY) || "[]"); }catch(e){ return []; } };
function trSave(l){ try{ localStorage.setItem(TR_KEY, JSON.stringify(l)); return true; }catch(e){ alert("This phone is out of room for tracks. Export and delete some old ones."); return false; } }
let rec = null;   // {pts:[[lat,lng,t,alt]], paused, start, name}
try{ rec = JSON.parse(localStorage.getItem(REC_KEY) || "null"); }catch(e){}
const recSave = () => { try{ rec ? localStorage.setItem(REC_KEY, JSON.stringify(rec)) : localStorage.removeItem(REC_KEY); }catch(e){} };
const trGrp = L.layerGroup().addTo(map);
const recLine = L.polyline([], {color:"#e11d48", weight:4, opacity:.9, interactive:false}).addTo(map);
let recBar = null, shown = {};
try{ shown = JSON.parse(localStorage.getItem("huntTracksShown") || "{}"); }catch(e){}
const TR_COLORS = ["#7c3aed", "#0369a1", "#b45309", "#15803d", "#be185d", "#334155"];
function drawTracks(){
  trGrp.clearLayers();
  trLoad().forEach((t, i) => { if(shown[t.id]){
    const line = L.polyline(t.pts.map(p => [p[0], p[1]]), {color:TR_COLORS[i % TR_COLORS.length], weight:4, opacity:.85}).addTo(trGrp);
    line.bindPopup(() => esc(t.name) + "<br>" + esc(fmtLen(pathLen(t.pts))));
  } });
}
window.huntOnFix = (ll, f) => {
  if(!rec || rec.paused) return;
  if(f && f.acc != null && f.acc > 50) return;      // skip rough fixes (they zig-zag)
  const p = rec.pts[rec.pts.length - 1];
  if(p && distM(p, ll) < Math.max(10, (f && f.acc) || 0)) return;
  rec.pts.push([+ll[0].toFixed(6), +ll[1].toFixed(6), Date.now(), f && f.alt != null ? Math.round(f.alt) : null]);
  recSave(); recDraw();
};
function recDraw(){
  recLine.setLatLngs(rec ? rec.pts.map(p => [p[0], p[1]]) : []);
  if(!rec){ if(recBar){ recBar.remove(); recBar = null; } return; }
  if(!recBar) recBar = toolBar("recbar");
  recBar.innerHTML = '<div class="info"><b></b><small></small></div><div class="hbtns"><button data-a="pause"></button><button data-a="stop">Stop</button></div>';
  recBar.querySelector("b").textContent = (rec.paused ? "Paused · " : "● Recording · ") + fmtLen(pathLen(rec.pts));
  recBar.querySelector("small").textContent = span(Date.now() - rec.start) + " since start · " + rec.pts.length + " points" + (NSH.last ? "" : " · waiting for GPS");
  recBar.querySelector('[data-a="pause"]').textContent = rec.paused ? "Resume" : "Pause";
  recBar.querySelector('[data-a="pause"]').onclick = () => { rec.paused = !rec.paused; recSave(); recDraw(); };
  recBar.querySelector('[data-a="stop"]').onclick = recStop;
}
function recStart(){
  closeSheet(); if(typeof setPanel === "function") setPanel("");
  if(rec) return recDraw();
  rec = {pts:[], paused:false, start:Date.now(), name:"Track " + new Date().toLocaleDateString([], {month:"short", day:"numeric"}) + " " + hm(Date.now())};
  if(NSH.last){ const f = NSH.lastFix; rec.pts.push([+NSH.last[0].toFixed(6), +NSH.last[1].toFixed(6), Date.now(), f && f.alt != null ? Math.round(f.alt) : null]); }
  recSave(); recDraw();
}
function recStop(){
  if(!rec) return;
  if(rec.pts.length >= 2){
    const l = trLoad(), t = {id:Date.now().toString(36), name:rec.name, made:rec.start, pts:rec.pts};
    l.unshift(t); if(!trSave(l.slice(0, 50))) return;
    shown[t.id] = true; try{ localStorage.setItem("huntTracksShown", JSON.stringify(shown)); }catch(e){}
  }
  rec = null; recSave(); recDraw(); drawTracks();
}
setInterval(() => { if(rec) recDraw(); }, 30000);

// GPX out
const xesc = t => String(t).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const iso = t => new Date(t).toISOString();
function gpx(tracks, wpts){
  let x = '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="NS Hunting" xmlns="http://www.topografix.com/GPX/1/1">\n';
  for(const w of wpts) x += '<wpt lat="' + (+w.lat).toFixed(6) + '" lon="' + (+w.lng).toFixed(6) + '"><name>' + xesc(w.name) + '</name>' +
    (KIND[w.icon] ? '<type>' + xesc(KIND[w.icon]) + '</type>' : '') + '</wpt>\n';
  for(const t of tracks){
    x += '<trk><name>' + xesc(t.name) + '</name><trkseg>\n';
    for(const p of t.pts) x += '<trkpt lat="' + p[0].toFixed(6) + '" lon="' + p[1].toFixed(6) + '">' + (p[3] != null ? '<ele>' + p[3] + '</ele>' : '') + (p[2] ? '<time>' + iso(p[2]) + '</time>' : '') + '</trkpt>\n';
    x += '</trkseg></trk>\n';
  }
  return x + '</gpx>\n';
}
async function saveFile(name, text){
  const f = new File([text], name, {type:"application/gpx+xml"});
  try{ if(navigator.canShare && navigator.canShare({files:[f]})){ await navigator.share({files:[f], title:name}); return; } }catch(e){ if(e && e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const fname = s => String(s).replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "track";

// GPX in: waypoints become your markers (on this phone), tracks and routes become tracks
const ICON_GUESS = [[/stand|ladder|tree ?stand/i, "🪜"], [/blind/i, "🛖"], [/cam(era)?\b|trail ?cam/i, "📷"], [/truck|park(ing)?|car\b/i, "🚗"], [/camp/i, "⛺"],
  [/deer|buck|doe/i, "🦌"], [/water|spring|creek/i, "💧"], [/scrape|rub|track/i, "🐾"]];
function importGPX(text){
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if(doc.getElementsByTagName("parsererror").length) throw new Error("That file isn't a GPX file the app can read.");
  const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };
  const nameOf = (el, d) => { const n = [...el.children].find(c => c.localName === "name"); return (n ? n.textContent : d).trim().slice(0, 60) || d; };
  const pt = el => { const lat = num(el.getAttribute("lat")), lng = num(el.getAttribute("lon"));
    if(lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    const e = [...el.children].find(c => c.localName === "ele"), t = [...el.children].find(c => c.localName === "time");
    const tm = t ? Date.parse(t.textContent) : NaN;
    return [+lat.toFixed(6), +lng.toFixed(6), isFinite(tm) ? tm : null, e && num(e.textContent) != null ? Math.round(num(e.textContent)) : null]; };
  const all = tag => [...doc.getElementsByTagNameNS("*", tag)];
  const wps = [], trs = [];
  for(const w of all("wpt").slice(0, 2000)){ const p = pt(w); if(!p) continue;
    let nm = nameOf(w, "Waypoint"), icon = "📍";
    const ty = [...w.children].find(c => c.localName === "type"), tyk = ty && Object.keys(KIND).find(k => KIND[k] === ty.textContent.trim());
    const lead = ICONS_ALL.find(i => nm.startsWith(i));
    if(tyk) icon = tyk;
    else if(lead){ icon = lead; nm = nm.slice(lead.length).trim() || nm; }
    else { const g = ICON_GUESS.find(([re]) => re.test(nm)); if(g) icon = g[1]; }
    wps.push({id:Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name:nm, icon, lat:p[0], lng:p[1], made:new Date().toLocaleString() + " (imported)"}); }
  for(const t of all("trk").concat(all("rte")).slice(0, 50)){
    const pts = [...t.getElementsByTagNameNS("*", t.localName === "trk" ? "trkpt" : "rtept")].slice(0, 20000).map(pt).filter(Boolean);
    if(pts.length >= 2) trs.push({id:Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name:nameOf(t, "Imported track"), made:Date.now(), pts});
  }
  return {wps, trs};
}
const ICONS_ALL = ["🦌","🛖","🪜","📷","🐾","🎯","🌽","🍎","💧","🚗","⛺","🔥","🥾","🌲","🎣","🏠","⚠️","📍","⭐"];
// marker kinds, written as the waypoint's <type> so other apps keep them as text (most GPS units can't show emoji)
const KIND = {"🦌":"Deer seen","🛖":"Ground blind","🪜":"Tree stand","📷":"Trail camera","🐾":"Tracks / rub / scrape","🎯":"Shot / deer down","🌽":"Bait pile","🍎":"Food source","💧":"Water","🚗":"Truck","⛺":"Camp","🔥":"Fire","🥾":"Trailhead","🌲":"Landmark tree","🎣":"Fishing spot","🏠":"House / no hunting","⚠️":"Hazard","📍":"Spot","⭐":"Favourite"};
function pickGPX(){
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".gpx,application/gpx+xml,application/xml,text/xml";
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if(!f) return;
    if(f.size > 8e6){ alert("That file is too big (over 8 MB)."); return; }
    let r; try{ r = importGPX(await f.text()); }catch(e){ alert(e.message || "Couldn't read that file."); return; }
    if(!r.wps.length && !r.trs.length){ alert("No waypoints or tracks found in that file."); return; }
    if(r.wps.length){ const m = NSH.markers; m.push(...r.wps); saveMarkers(); drawMarkers(); }
    if(r.trs.length){ const l = trLoad(); for(const t of r.trs){ l.unshift(t); shown[t.id] = true; }
      if(trSave(l.slice(0, 50))){ try{ localStorage.setItem("huntTracksShown", JSON.stringify(shown)); }catch(e){} } drawTracks();
      const b = L.latLngBounds(r.trs.flatMap(t => t.pts.map(p => [p[0], p[1]]))); if(b.isValid()) map.fitBounds(b, {padding:[30, 30]}); }
    openTracks("Added " + [r.trs.length ? r.trs.length + (r.trs.length === 1 ? " track" : " tracks") : "", r.wps.length ? r.wps.length + (r.wps.length === 1 ? " marker" : " markers") : ""].filter(Boolean).join(" and ") + " from " + f.name + ".");
  };
  inp.click();
}
function openTracks(msg){
  if(typeof setPanel === "function") setPanel("");
  sheet.dataset.mode = "tracks"; sheet.hidden = false;
  const l = trLoad();
  let h = '<h2>Tracks and GPX <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>';
  if(msg) h += '<p class="note"><b>' + esc(msg) + '</b></p>';
  h += '<div class="row"><button id="trRec" class="primary">' + (rec ? "Show recording" : "Record a track") + '</button><button id="trImp">Import GPX</button></div>';
  h += '<div class="row"><button id="trAll"' + (l.length || NSH.markers.length ? '' : ' disabled') + '>Export all as GPX</button></div>';
  h += '<p class="note">Keep the app open while recording: phones stop GPS when it\u2019s in the background. GPX works with Garmin, onX, Gaia and most mapping apps. Export all includes your markers.</p>';
  if(!l.length) h += '<p class="note">No saved tracks yet.</p>';
  else h += '<ul class="mlist trl">' + l.map(t => '<li data-id="' + esc(t.id) + '"><span class="nm">' + esc(t.name) + '<small>' + esc(new Date(t.made).toLocaleDateString([], {month:"short", day:"numeric", year:"numeric"})) + ' · ' + esc(fmtLen(pathLen(t.pts))) + '</small></span>' +
    '<span class="tb"><button data-a="show">' + (shown[t.id] ? "Hide" : "Show") + '</button><button data-a="gpx">GPX</button><button data-a="ren" aria-label="Rename">✎</button><button data-a="del" class="danger" aria-label="Delete">🗑</button></span></li>').join("") + '</ul>';
  sheet.innerHTML = h;
  const q = s => sheet.querySelector(s);
  q("#shClose").onclick = closeSheet;
  q("#trRec").onclick = recStart;
  q("#trImp").onclick = pickGPX;
  q("#trAll").onclick = () => saveFile("ns-hunting-" + new Date().toISOString().slice(0, 10) + ".gpx", gpx(trLoad(), NSH.markers));
  sheet.querySelectorAll(".trl li").forEach(li => li.querySelectorAll("[data-a]").forEach(b => b.onclick = () => {
    const all = trLoad(), t = all.find(x => x.id === li.dataset.id); if(!t) return;
    const a = b.dataset.a;
    if(a === "show"){ shown[t.id] = !shown[t.id]; try{ localStorage.setItem("huntTracksShown", JSON.stringify(shown)); }catch(e){} drawTracks();
      if(shown[t.id]){ const bb = L.latLngBounds(t.pts.map(p => [p[0], p[1]])); if(bb.isValid()) map.fitBounds(bb, {padding:[30, 30]}); } openTracks(); }
    if(a === "gpx") saveFile(fname(t.name) + ".gpx", gpx([t], []));
    if(a === "ren"){ const n = prompt("Track name", t.name); if(n && n.trim()){ t.name = n.trim().slice(0, 60); trSave(all); drawTracks(); openTracks(); } }
    if(a === "del"){ if(b.dataset.sure){ trSave(all.filter(x => x.id !== t.id)); delete shown[t.id]; drawTracks(); openTracks(); } else { b.dataset.sure = "1"; b.textContent = "Delete?"; } }
  }));
}
H.openTracks = openTracks; H.gpx = gpx; H.importGPX = importGPX;
drawTracks(); if(rec) recDraw();
H.addTool({id:"tracks", ic:"🥾", t:"Tracks and GPX", d: () => rec ? "Recording now" : "Record where you walk; import and export GPX (Garmin, onX)", run:openTracks});

// ---------- Hillshade and slope (Natural Resources Canada HRDEM lidar mosaic) ----------
// Bare-earth elevation from lidar (1 m) and, where there's no lidar, satellite stereo (2 m). Open Government
// Licence - Canada. Covers all of Nova Scotia; places without data (the ocean, and gaps in other provinces)
// come back plain grey, which the blending below hides. Map images only: no position is sent anywhere else.
const HRDEM = "https://datacube.services.geo.ca/wrapper/ogc/elevation-hrdem-mosaic";
const reliefPane = map.createPane("hunt-relief"), slopePane = map.createPane("hunt-slope");
// above the base map (200), below crown land and markers (400)
Object.assign(reliefPane.style, {zIndex:240, pointerEvents:"none", mixBlendMode:"multiply", filter:"brightness(1.25) contrast(1.7)"});
// NRCan's slope colours run dark (flat) to yellow (steep). Turn that into "shade steep ground only":
// brightness, then grey, then threshold on lightness, then invert, so gentle ground is white and vanishes under multiply.
Object.assign(slopePane.style, {zIndex:245, pointerEvents:"none", mixBlendMode:"multiply", opacity:"0.7",
  filter:"grayscale(1) brightness(.714) contrast(5.6) invert(1)"});
const hrdem = (layer, style, pane) => L.tileLayer.wms(HRDEM, {layers:layer, styles:style, format:"image/png", transparent:true, version:"1.3.0",
  tileSize:512, pane, minZoom:9, maxZoom:19, keepBuffer:1, updateWhenZooming:false,
  attribution:'Relief: <a href="https://open.canada.ca/en/open-government-licence-canada">Natural Resources Canada</a>'});
const reliefLayers = {relief: hrdem("dtm-hillshade", "", "hunt-relief"), slope: hrdem("dtm-slope", "slope_color", "hunt-slope")};
// a small note while zoomed out too far for the relief to draw (it needs zoom 9 or closer)
let reliefChip = null;
function reliefHint(){
  const show = (NSH.layerOn.relief || NSH.layerOn.slope) && map.getZoom() < 9;
  if(show && !reliefChip){
    reliefChip = document.createElement("span"); reliefChip.className = "windchip";
    reliefChip.textContent = "Zoom in to see hillshade and slope";
    const w = document.getElementById("windChip"); if(w) w.after(reliefChip); else NSH.alertBox.appendChild(reliefChip);
  }
  if(!show && reliefChip){ reliefChip.remove(); reliefChip = null; }
}
H.applyLayer = k => {
  if(k === "scent"){ if(NSH.layerOn.scent) scentGroup.addTo(map); else map.removeLayer(scentGroup); if(H.drawScent) H.drawScent(true); return true; }
  const lyr = reliefLayers[k]; if(!lyr) return false;
  if(NSH.layerOn[k]) lyr.addTo(map); else map.removeLayer(lyr);
  reliefHint();
  return true;
};
map.on("zoomend", reliefHint);
Object.keys(reliefLayers).forEach(H.applyLayer);

// ---------- Wind forecast and scent cones (ECCC HRDPS model, hourly, up to 24 hours ahead) ----------
// Uses the same Nova Scotia-wide 10 km grid as the wind layer, so the request never says where you are, every phone
// in the party shares the same cached answers, and saved hours work with no signal.
const FG = {lat0:43.4, lng0:-66.4, step:0.1, nLat:37, nLng:68};
const FC_KEY = "huntWindFc1", FC_KEEP = 3 * HOUR;   // a saved forecast hour is refreshed after 3 hours
const STANDS = {"🪜":1, "🛖":1};
let fcHour = 0;                                     // hours ahead the scent cones show (0 = now)
let fc = {};
try{ fc = JSON.parse(localStorage.getItem(FC_KEY) || "{}") || {}; }catch(e){ fc = {}; }
const hourStart = ms => { const d = new Date(ms); d.setMinutes(0, 0, 0); return d.getTime(); };
const utcKey = ms => new Date(ms).toISOString().slice(0, 13);   // 2026-12-18T21
function fcTidy(){
  const cut = utcKey(hourStart(Date.now()));
  for(const k of Object.keys(fc)) if(k < cut) delete fc[k];
  try{ localStorage.setItem(FC_KEY, JSON.stringify(fc)); }catch(e){
    const ks = Object.keys(fc).sort(); while(ks.length > 6) delete fc[ks.pop()];
    try{ localStorage.setItem(FC_KEY, JSON.stringify(fc)); }catch(e2){}
  }
}
const fcBusy = {};
// wind grid for a forecast hour (ms at the top of the hour); null when it can't be had
async function fcGet(ms){
  const k = utcKey(ms), have = fc[k];
  if(have && (Date.now() - have.t < FC_KEEP || !navigator.onLine)) return have;
  if(!navigator.onLine) return have || null;
  if(!fcBusy[k]) fcBusy[k] = (async () => {
    const hs = FG.step / 2, box = [FG.lat0 - hs, FG.lng0 - hs, FG.lat0 + (FG.nLat - 1) * FG.step + hs, FG.lng0 + (FG.nLng - 1) * FG.step + hs];
    try{
      const [ws, wd] = await Promise.all(["WSPD", "WD"].map(f => NSH.ecGrid(f, ...box, FG.nLng, FG.nLat, k)));
      fc[k] = {t:Date.now(), sp:ws.map(v => Math.round((v || 0) * 36) / 10), dr:wd.map(v => Math.round(v || 0))};
      fcTidy();
    }catch(e){}
    delete fcBusy[k];
    return fc[k] || null;
  })();
  return fcBusy[k];
}
// wind at a point from one grid: {k km/h, from degrees}
function fcAt(f, lat, lng){
  const fy = (lat - FG.lat0) / FG.step, fx = (lng - FG.lng0) / FG.step;
  if(!f || fx < 0 || fy < 0 || fx > FG.nLng - 1 || fy > FG.nLat - 1) return null;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, FG.nLng - 1), y1 = Math.min(y0 + 1, FG.nLat - 1), tx = fx - x0, ty = fy - y0;
  const uv = (y, x) => { const i = y * FG.nLng + x, s = f.sp[i], a = (f.dr[i] + 180) * Math.PI / 180; return [s * Math.sin(a), s * Math.cos(a)]; };
  const a = uv(y0, x0), b = uv(y0, x1), c = uv(y1, x0), d = uv(y1, x1);
  const mix = n => (a[n] * (1 - tx) + b[n] * tx) * (1 - ty) + (c[n] * (1 - tx) + d[n] * tx) * ty;
  const u = mix(0), v = mix(1);
  return {k:Math.hypot(u, v), from:(Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360};
}
H.fcAt = fcAt;
// wind for "hours ahead" (0 = the live wind layer's current field)
function windAt(lat, lng, f){
  if(!fcHour){ const w = NSH.windLayer && NSH.windLayer.at(lat, lng); return w ? {k:w.k, from:w.from, g:w.g} : null; }
  return fcAt(f, lat, lng);
}
// scent cone: a wedge from the stand pointing downwind. Calm air pools scent all around.
function cone(lat, lng, w){
  const km = w.k, len = Math.min(600, 150 + 15 * km);
  const half = km < 5 ? 60 : km < 10 ? 35 : 22, to = (w.from + 180) % 360;
  const off = (d, b) => { const r = b * Math.PI / 180; return [lat + d * Math.cos(r) / 111320, lng + d * Math.sin(r) / (111320 * Math.cos(lat * Math.PI / 180))]; };
  const pts = [[lat, lng]];
  for(let b = -half; b <= half; b += half / 6) pts.push(off(len, to + b));
  return pts;
}
// pink and dashed, so it never looks like an orange shooting-direction wedge
const coneStyle = {color:"#be185d", weight:1.5, dashArray:"4 4", fillColor:"#f9a8d4", fillOpacity:.35, interactive:false, pane:"hunt-scent"};
const scentPane = map.createPane("hunt-scent"); scentPane.style.zIndex = 420; scentPane.style.pointerEvents = "none";
const scentGroup = L.layerGroup();
let scentSig = "", scentNote = null;
const stands = () => NSH.allMarkers().filter(m => !m.del && STANDS[m.icon] && isFinite(m.lat) && isFinite(m.lng));
const aheadMs = () => hourStart(Date.now()) + fcHour * HOUR;
async function drawScent(force){
  if(!NSH.layerOn.scent){ scentGroup.clearLayers(); scentSig = ""; scentNoteSet(""); return; }
  const f = fcHour ? await fcGet(aheadMs()) : null;
  const ws = NSH.windLayer && NSH.windLayer._state().field;
  const list = stands();
  const sig = fcHour + "|" + (fcHour ? (f ? f.t : 0) : (ws ? ws.t : 0)) + "|" + list.map(m => m.id + m.lat + m.lng + m.icon).join(",");
  if(sig === scentSig && !force) return;
  scentSig = sig; scentGroup.clearLayers();
  let missing = 0;
  for(const m of list){
    const w = windAt(m.lat, m.lng, f);
    if(!w){ missing++; continue; }
    if(w.k < 3) L.circle([m.lat, m.lng], {...coneStyle, radius:120}).addTo(scentGroup);
    else L.polygon(cone(m.lat, m.lng, w), coneStyle).addTo(scentGroup);
  }
  scentNoteSet(!list.length ? "Scent cones: add a Tree stand or Ground blind marker"
    : missing === list.length ? (fcHour && !navigator.onLine ? "Scent cones: that hour isn't saved, needs signal" : "Scent cones: no wind yet for your stands")
    : fcHour ? "Scent cones for " + when(aheadMs(), Date.now()) : "");
}
function scentNoteSet(t){
  if(t && !scentNote){
    scentNote = document.createElement("span"); scentNote.className = "windchip";
    const w = document.getElementById("windChip"); if(w) w.after(scentNote); else NSH.alertBox.appendChild(scentNote);
  }
  if(scentNote){ if(t) scentNote.textContent = t; else { scentNote.remove(); scentNote = null; } }
}
setInterval(() => drawScent(false), 20000);   // picks up new or moved stands and fresh wind
H.drawScent = drawScent;

function openWindFc(){
  if(typeof setPanel === "function") setPanel(""); sheet.dataset.mode = "windfc"; sheet.hidden = false;
  const now = Date.now(), {c, label} = where();
  const ns = c[0] > 43.3 && c[0] < 47.1 && c[1] > -66.5 && c[1] < -59.6;
  const saved = Object.keys(fc).length;
  sheet.innerHTML = '<h2>Wind forecast and scent <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
    (ns ? "" : '<p class="warnnote">The wind forecast covers Nova Scotia only for now.</p>') +
    '<label class="psub" for="fcH">Hour: <b id="fcWhen"></b></label>' +
    '<input type="range" id="fcH" min="0" max="24" step="1" value="' + fcHour + '" style="width:100%">' +
    '<div id="fcBody" class="note"></div>' +
    '<label class="row"><input type="checkbox" id="fcCone"' + (NSH.layerOn.scent ? " checked" : "") + '> Show scent cones at my stands on the map</label>' +
    '<p class="psub">Cones point downwind from each Tree stand and Ground blind marker. They are a guide: scent swirls in light wind and follows valleys.</p>' +
    '<p><button class="btnlink" id="fcSave">Save the next 24 hours for no signal</button> <span id="fcSaveMsg" class="psub">' + (saved ? saved + " hours saved" : "") + '</span></p>' +
    '<p class="credits">Forecast: Environment and Climate Change Canada (HRDPS model), 10 km grid, refreshed every few hours.</p>';
  const q = s => sheet.querySelector(s);
  q("#shClose").onclick = closeSheet;
  const show = async () => {
    const ms = fcHour ? hourStart(Date.now()) + fcHour * HOUR : Date.now();
    q("#fcWhen").textContent = fcHour ? when(ms, Date.now()) + " (" + fcHour + " h ahead)" : "now";
    const body = q("#fcBody"); if(!body) return;
    body.textContent = fcHour ? "Getting the forecast…" : "";
    const f = fcHour ? await fcGet(ms) : null;
    if(!q("#fcBody") || +q("#fcH").value !== fcHour) return;
    if(fcHour && !f){ body.innerHTML = navigator.onLine ? "Couldn't get that hour from Environment Canada. Try again in a minute." : "That hour isn't saved on this phone. It needs signal once."; return; }
    const line = (name, lat, lng) => { const w = windAt(lat, lng, f); if(!w) return "<li>" + esc(name) + ": no wind data here</li>";
      return "<li><b>" + esc(name) + "</b>: " + (w.k < 3 ? "calm, scent pools around you" : Math.round(w.k) + " km/h from " + NSH.compassName(w.from) +
        (w.g ? ", gusts " + Math.round(w.g) : "") + ". Scent drifts " + NSH.compassName((w.from + 180) % 360)) + "</li>"; };
    const st = stands();
    body.innerHTML = '<ul class="plist">' + line(label, c[0], c[1]) + st.map(m => line(m.name || ICON_LABEL[m.icon], m.lat, m.lng)).join("") + "</ul>" +
      (st.length ? "" : '<p class="psub">Add a Tree stand or Ground blind marker to see where its scent goes.</p>');
  };
  q("#fcH").oninput = () => { fcHour = +q("#fcH").value; show(); drawScent(true); };
  q("#fcCone").onchange = () => {
    const on = q("#fcCone").checked; NSH.layerOn.scent = on;
    try{ localStorage.setItem("layers", JSON.stringify(NSH.layerOn)); }catch(e){}
    const cb = document.querySelector('#layers input[data-k="scent"]'); if(cb) cb.checked = on;
    H.applyLayer("scent");
  };
  q("#fcSave").onclick = async () => {
    const b = q("#fcSave"), msg = q("#fcSaveMsg"); b.disabled = true;
    let got = 0;
    // one hour about every 2.5 s, to stay well inside the weather server's limit
    for(let h = 1; h <= 24; h++){
      if(!q("#fcSaveMsg")) return;
      msg.textContent = "Saving " + h + " of 24…";
      const had = fc[utcKey(hourStart(Date.now()) + h * HOUR)];
      if(await fcGet(hourStart(Date.now()) + h * HOUR)) got++;
      else if(!navigator.onLine) break;
      if(!had) await new Promise(r => setTimeout(r, 2500));
    }
    if(q("#fcSaveMsg")){ msg.textContent = got ? got + " hours saved on this phone" : "Couldn't reach Environment Canada"; b.disabled = false; }
  };
  show();
}
const ICON_LABEL = {"🪜":"Tree stand", "🛖":"Ground blind"};
H.openWindFc = openWindFc;
H.addTool({id:"windfc", ic:"🍃", t:"Wind forecast and scent", d:"Hour by hour wind for the next day, and which way your scent goes from each stand", run:openWindFc});

if(typeof sunTick === "function") sunTick();
})();
