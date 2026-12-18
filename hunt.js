// NS Hunting: extra hunting tools, kept out of app.js (which it reads through the NSH object app.js leaves behind).
//   Legal shooting hours and today's open seasons (Nova Scotia), with a harvest-report reminder after a deer-down marker.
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
H.addTool({id:"today", t:"Today: legal hours and seasons", d:"Shooting hours, what's open, your deer zone", run:openToday});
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

if(typeof sunTick === "function") sunTick();
})();
