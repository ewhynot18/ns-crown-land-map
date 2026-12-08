// "Oh Deer!" — the side game for slow days in the stand.
// Solo: levels, like the old light-gun duck game but with deer (all original art, drawn on a canvas).
// Party: one hunter, everyone else is a deer; players drop in and out. The best deer of a round becomes the next hunter.
// Multiplayer messages ride the party's encrypted channel and are kept few (about 2 + 2 per deer per round).
(() => {
"use strict";

// ---------- words ----------
const LINES = {
  enter: ["Oh deer, here we go!", "Doe-n't even think about it.", "I'm too young to be jerky!", "Your scope's crooked, bud.",
    "Buck around and find out.", "Hasta la venison, baby.", "Fawn-tastic morning, eh?", "Can't catch me, I'm the venison man!",
    "Double-double in the blind? Rookie.", "I've got places to be. Mostly the woods.", "Smells like bait pile and bad decisions."],
  hit: ["Tell my does I loved them…", "Worth it. That was good corn.", "Not the face!", "I regret nothing!", "Rest in venison.",
    "Avenge meeee…", "Tell Gary he owes me twenty.", "Ow. Rude.", "I see the light… is it a truck?", "Should've stayed in the cedar."],
  escape: ["Smell ya later!", "Catch me at the bait pile!", "Missed me, missed me!", "Try the next zone over!",
    "See ya in the freezer… NOT!", "Tag's still in your pocket, bud.", "Back to the swamp!"],
  dodge: ["Felt the breeze on that one!", "Too slow!", "Antler-ly close!", "Nice try, sharpshooter.", "Whoa! My tail!"],
  gary: ["Just checkin' the stand, don't mind me!", "Anyone seen my thermos?", "Your mother says supper's at six!"],
  garyHit: ["HEY! Blaze orange, bud!", "I'M WEARING ORANGE!", "Ow! I'm telling your mother!"],
  shrub: ["That shrub had it coming.", "Got the bush. Great.", "Shrubbery: 0. You: still 0."],
  pass: ["Freezer's filling up.", "Venison secured.", "The deer are talking about you."],
  fail: ["Freezer's still empty.", "The deer are laughing.", "Back to the bait pile, bud."]
};
const STYLES = {zig:"Zig-zagger", sprint:"Sprinter", sneak:"Sneaky"};
const pick = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ls = {get(k, d){ try{ const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } },
            set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }};
function rng(seed){ let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// ---------- styles + screen ----------
const css = document.createElement("style");
css.textContent = `
.gm{position:fixed;inset:0;z-index:3000;background:#1d2a20;touch-action:none;user-select:none;-webkit-user-select:none;font-family:system-ui,sans-serif;color:#fff}
.gm canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.gm .gm-top{position:absolute;z-index:3;left:0;right:0;top:0;padding:calc(8px + env(safe-area-inset-top,0px)) 10px 0;display:flex;align-items:center;gap:8px;pointer-events:none}
.gm .gm-top > *{pointer-events:auto}
.gm .gm-pill{background:rgba(0,0,0,.45);border-radius:999px;padding:6px 12px;font:800 15px system-ui,sans-serif;letter-spacing:.02em}
.gm .gm-pill small{font-weight:600;opacity:.8;margin-right:4px}
.gm .gm-top .xbtn{margin-left:auto}
.gm .gm-snd{width:40px;height:40px;border-radius:50%;border:0;background:rgba(0,0,0,.45);color:#fff;font-size:18px;padding:0}
.gm .gm-bot{position:absolute;left:0;right:0;bottom:0;padding:0 12px calc(10px + env(safe-area-inset-bottom,0px));display:flex;align-items:flex-end;gap:10px;pointer-events:none}
.gm .gm-box{background:rgba(0,0,0,.55);border-radius:12px;padding:6px 10px;font:700 12px system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em}
.gm .gm-shells span{display:inline-block;width:9px;height:20px;margin-right:4px;border-radius:2px 2px 1px 1px;background:linear-gradient(#c62828 0 65%,#d4a017 65%);vertical-align:middle}
.gm .gm-shells span.used{opacity:.18}
.gm .gm-tally{flex:1;display:flex;flex-wrap:wrap;gap:3px;align-items:center}
.gm .gm-tally i{width:14px;height:10px;border-radius:5px;background:#e9e2cf;opacity:.35}
.gm .gm-tally i.hit{background:#d32f2f;opacity:1}
.gm .gm-tally i.miss{background:#e9e2cf;opacity:.9}
.gm .gm-tally i.need{outline:2px solid #ffb300}
.gm .gm-juke{position:absolute;right:14px;bottom:calc(70px + env(safe-area-inset-bottom,0px));width:92px;height:92px;border-radius:50%;border:4px solid #fff;background:#e65100;color:#fff;font:900 20px system-ui,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.4)}
.gm .gm-juke small{display:block;font:700 12px system-ui,sans-serif}
.gm .gm-juke:disabled{opacity:.4}
.gm .gm-scr{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:calc(60px + env(safe-area-inset-top,0px)) 16px calc(16px + env(safe-area-inset-bottom,0px));background:rgba(10,18,12,.55);overflow:auto}
.gm .gm-card{width:100%;max-width:400px;max-height:100%;overflow:auto;background:#fbf7ec;color:#1f2a1c;border-radius:18px;padding:18px 16px;box-shadow:0 10px 30px rgba(0,0,0,.45);border-top:8px solid #e65100}
.gm .gm-card h1{margin:0;font:900 italic 40px/1 system-ui,sans-serif;letter-spacing:-.02em;color:#e65100;text-shadow:2px 2px 0 #1f2a1c}
.gm .gm-card h2{margin:0 0 6px;font:900 22px system-ui,sans-serif}
.gm .gm-card h3{margin:14px 0 6px;font:800 12px system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;color:#5b6b55}
.gm .gm-card p{margin:6px 0;font-size:14px;line-height:1.4}
.gm .gm-card .sub{color:#5b6b55;font-size:13px}
.gm .gm-card button.gb{display:block;width:100%;margin-top:10px;min-height:48px;border-radius:12px;border:0;font:800 16px system-ui,sans-serif;background:#1f2a1c;color:#fff}
.gm .gm-card button.gb.alt{background:#fff;color:#1f2a1c;border:2px solid #1f2a1c}
.gm .gm-card button.gb.go{background:#e65100}
.gm .gm-card button.gb:disabled{opacity:.45}
.gm .gm-card table{width:100%;border-collapse:collapse;font-size:14px}
.gm .gm-card td{padding:5px 4px;border-bottom:1px solid #e5dfcc}
.gm .gm-card td.n{text-align:right;font-weight:800;font-variant-numeric:tabular-nums}
.gm .gm-card tr.me td{background:#fff3d6}
.gm .gm-chips{display:flex;gap:6px;flex-wrap:wrap}
.gm .gm-chips button{flex:1;min-height:40px;border-radius:10px;border:2px solid #1f2a1c;background:#fff;color:#1f2a1c;font:700 14px system-ui,sans-serif;padding:0 8px}
.gm .gm-chips button.on{background:#1f2a1c;color:#fff}
.gm .gm-card select,.gm .gm-card input{width:100%;min-height:44px;border-radius:10px;border:2px solid #1f2a1c;padding:0 10px;font:600 15px system-ui,sans-serif;background:#fff;color:#1f2a1c}
.gm .gm-toast{position:absolute;left:50%;top:calc(64px + env(safe-area-inset-top,0px));transform:translateX(-50%);background:#1f2a1c;color:#fff;border-radius:12px;padding:10px 14px;font:700 14px system-ui,sans-serif;max-width:92%;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,.4);z-index:2}
.gm .gm-toast button{margin-left:8px;border:0;border-radius:8px;background:#e65100;color:#fff;font:800 14px system-ui,sans-serif;padding:8px 10px}
`;
document.head.appendChild(css);

const root = document.createElement("div");
root.className = "gm"; root.hidden = true;
root.innerHTML = `<canvas></canvas>
<div class="gm-top"><span class="gm-pill" id="gmScore"><small>Score</small>0</span><span class="gm-pill" id="gmLevel"></span>
<button class="gm-snd" id="gmSnd" aria-label="Sound on or off">🔊</button><button class="xbtn" id="gmX" aria-label="Close">×</button></div>
<div class="gm-bot"><div class="gm-box gm-shells" id="gmShells"></div><div class="gm-box gm-tally" id="gmTally"></div></div>
<button class="gm-juke" id="gmJuke" hidden>JUKE!<small>3 left</small></button>
<div class="gm-scr" id="gmScr"><div class="gm-card" id="gmCard"></div></div>`;
document.body.appendChild(root);
const cv = root.querySelector("canvas"), ctx = cv.getContext("2d");
const $ = id => root.querySelector("#" + id);
const scr = $("gmScr"), card = $("gmCard"), juke = $("gmJuke");

// ---------- world ----------
// The world is 100 units wide; its height follows the screen. Depth z: 0 = far edge of the field, 1 = right in front.
const W = 100, DT = 1 / 60;
let H = 200, k = 4, dpr = 1, bg = null;
const horizon = () => H * 0.40, nearY = () => H * 0.80;
const groundY = z => horizon() + 6 + z * (nearY() - horizon() - 6);
const scaleAt = z => 0.42 + 0.58 * z;
const BUSHES = [{x:10, rx:11, ry:8}, {x:52, rx:9, ry:7}, {x:90, rx:12, ry:8.5}];
const bushY = () => nearY() + 4;

function resize(){
  const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight;
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  k = w / W; H = h / k;
  drawBackground();
}
function drawBackground(){
  bg = document.createElement("canvas"); bg.width = cv.width; bg.height = cv.height;
  const g = bg.getContext("2d"); g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
  const hz = horizon();
  let gr = g.createLinearGradient(0, 0, 0, hz);
  gr.addColorStop(0, "#2b3f6b"); gr.addColorStop(.55, "#e98d5a"); gr.addColorStop(1, "#f7cf8a");
  g.fillStyle = gr; g.fillRect(0, 0, W, hz + 1);
  g.fillStyle = "rgba(255,240,200,.9)"; g.beginPath(); g.arc(72, hz - 6, 7, 0, Math.PI * 2); g.fill();
  // far hills
  g.fillStyle = "#5c6b78"; g.beginPath(); g.moveTo(0, hz);
  for(let x = 0; x <= W; x += 5) g.lineTo(x, hz - 9 - 5 * Math.sin(x / 13) - 3 * Math.sin(x / 5.3));
  g.lineTo(W, hz); g.fill();
  // spruce line
  const r = rng(7);
  for(let row = 0; row < 2; row++){
    g.fillStyle = row ? "#1f3a2b" : "#2f4a3a";
    for(let x = -3; x < W + 4; x += 2.2 + r() * 2){
      const h = 7 + r() * 9 + row * 3, b = hz + 1 + row;
      g.beginPath(); g.moveTo(x, b - h); g.lineTo(x - 2.4 - row, b); g.lineTo(x + 2.4 + row, b); g.fill();
    }
  }
  // field
  gr = g.createLinearGradient(0, hz, 0, H);
  gr.addColorStop(0, "#9b8f4f"); gr.addColorStop(.4, "#8a7f3c"); gr.addColorStop(1, "#5d6b2c");
  g.fillStyle = gr; g.fillRect(0, hz, W, H - hz);
  g.strokeStyle = "rgba(60,60,20,.35)"; g.lineWidth = .25;
  for(let i = 0; i < 260; i++){
    const z = r(), x = r() * W, y = groundY(z) + r() * 3, s = scaleAt(z);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - .6 * s, y - 2 * s); g.moveTo(x, y); g.lineTo(x + .5 * s, y - 2.2 * s); g.stroke();
  }
  // a hunting stand at the treeline, for flavour
  g.strokeStyle = "#3b2a1a"; g.lineWidth = .5;
  g.beginPath(); g.moveTo(18, hz + 4); g.lineTo(19.5, hz - 6); g.moveTo(23, hz + 4); g.lineTo(21.5, hz - 6); g.stroke();
  g.fillStyle = "#4a3520"; g.fillRect(18.6, hz - 8.5, 3.8, 2.6);
}
function drawBushes(g){
  const y = bushY();
  for(const b of BUSHES){
    g.fillStyle = "#2c4a24";
    for(let i = -2; i <= 2; i++){ g.beginPath(); g.ellipse(b.x + i * b.rx * .38, y - Math.abs(i) * -1.2, b.rx * .5, b.ry * (1 - Math.abs(i) * .12), 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "#3d6330";
    for(let i = -1; i <= 1; i++){ g.beginPath(); g.ellipse(b.x + i * b.rx * .4, y - b.ry * .45, b.rx * .32, b.ry * .45, 0, 0, Math.PI * 2); g.fill(); }
  }
}
function inBush(x, y){
  const by = bushY();
  return BUSHES.some(b => ((x - b.x) / (b.rx * 1.05)) ** 2 + ((y - by) / b.ry) ** 2 < 1);
}

// ---------- drawing the critters ----------
function drawDeer(g, e, t){
  const s = scaleAt(e.z), x = e.x, y = groundY(e.z) - e.hop;
  g.save(); g.translate(x, y); g.scale(s * e.dir, s);
  if(e.state === "dead"){ const f = Math.min(1, e.fallT * 3); g.translate(0, -f * 1.2); g.rotate(f * Math.PI / 2); }
  const run = (e.state === "run" || e.state === "bolt") && !e.pausedT;
  const ph = e.phase, sw = run ? Math.sin(ph) * .6 : 0;
  g.lineCap = "round"; g.strokeStyle = "#5b3a20"; g.lineWidth = 1.1;
  const leg = (hx, a) => { g.beginPath(); g.moveTo(hx, -6.5); g.lineTo(hx + Math.sin(a) * 4.5, -6.5 + Math.cos(a) * 6.3); g.stroke(); };
  leg(-4.6, sw); leg(-3.2, -sw); leg(3.4, -sw * .9); leg(4.8, sw * .9);
  // tail: the white flag goes up when they run
  g.fillStyle = "#fff"; g.beginPath(); g.ellipse(-6.6, run ? -10.4 : -8.6, 1.1, run ? 2 : 1.3, run ? -.5 : .2, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#8b5a2b"; g.beginPath(); g.ellipse(0, -8.2, 6.6, 3.3, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#c79c6c"; g.beginPath(); g.ellipse(.5, -6.6, 4.6, 1.4, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#8b5a2b"; g.beginPath(); g.moveTo(3.6, -10.4); g.lineTo(7, -15); g.lineTo(9.3, -13.8); g.lineTo(6.4, -7.4); g.fill();
  g.fillStyle = "#fff"; g.beginPath(); g.ellipse(7.7, -12.6, .9, 1.6, .6, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#93603a"; g.beginPath(); g.ellipse(8.8, -15, 2.7, 1.55, .25, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(10.9, -14.1, 1.2, .9, .25, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#111"; g.beginPath(); g.arc(11.9, -14, .45, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#7a4e26"; g.beginPath(); g.ellipse(7.3, -17, .8, 1.7, -.5, 0, Math.PI * 2); g.fill();
  if(e.buck){
    g.strokeStyle = "#efe4c4"; g.lineWidth = .65;
    g.beginPath(); g.moveTo(8.2, -16.2); g.quadraticCurveTo(7.2, -20.5, 10.8, -21.4);
    g.moveTo(7.9, -18.2); g.lineTo(7, -20.2); g.moveTo(8.4, -19.6); g.lineTo(8.6, -21.6); g.moveTo(9.6, -20.9); g.lineTo(10.4, -22.6); g.stroke();
  }
  if(e.state === "dead"){
    g.strokeStyle = "#111"; g.lineWidth = .35;
    g.beginPath(); g.moveTo(8.5, -15.9); g.lineTo(9.7, -14.7); g.moveTo(9.7, -15.9); g.lineTo(8.5, -14.7); g.stroke();
    g.fillStyle = "#e57373"; g.beginPath(); g.ellipse(11.3, -13.1, .5, .9, .3, 0, Math.PI * 2); g.fill();   // tongue out
  } else { g.fillStyle = "#111"; g.beginPath(); g.arc(9.1, -15.3, .42, 0, Math.PI * 2); g.fill(); }
  if(e.jukeT > 0){ g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = .4; for(let i = 0; i < 3; i++){ g.beginPath(); g.moveTo(-8 - i * 1.6, -9 + i * 1.5); g.lineTo(-11 - i * 1.6, -9 + i * 1.5); g.stroke(); } }
  g.restore();
}
function drawGary(g, e){
  const s = scaleAt(e.z), x = e.x, y = groundY(e.z);
  g.save(); g.translate(x, y); g.scale(s * e.dir, s);
  const sw = e.state === "dead" ? 0 : Math.sin(e.phase) * .5;
  g.lineCap = "round"; g.strokeStyle = "#3a3f2a"; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(0, -7); g.lineTo(Math.sin(sw) * 3, 0); g.moveTo(0, -7); g.lineTo(-Math.sin(sw) * 3, 0); g.stroke();
  g.fillStyle = "#ff6d00"; g.fillRect(-2.6, -15, 5.2, 8.5);
  g.fillStyle = "#3a3f2a"; g.fillRect(-.4, -15, .8, 8.5);
  g.strokeStyle = "#ff6d00"; g.lineWidth = 1.3; g.beginPath(); g.moveTo(1.6, -13.5); g.lineTo(4, -10 + sw * 2); g.stroke();
  g.fillStyle = "#e0ac7e"; g.beginPath(); g.arc(.4, -17.4, 2.1, 0, Math.PI * 2); g.fill();
  if(!e.hatOff){ g.fillStyle = "#ff6d00"; g.fillRect(-2.2, -20.2, 4.8, 1.8); g.fillRect(-.2, -19, 4, .7); }
  else { g.fillStyle = "#ff6d00"; g.save(); g.translate(1, -24 - e.fallT * 6); g.rotate(e.fallT * 6); g.fillRect(-2.4, -.9, 4.8, 1.8); g.restore(); }
  g.fillStyle = "#6d4c41"; g.fillRect(-1.6, -16.4, 3.6, .9);   // moustache
  g.restore();
}
function bubble(g, x, y, text){
  g.save(); g.font = "700 3.3px system-ui,sans-serif";
  const w = Math.min(64, g.measureText(text).width + 4), h = 6;
  let bx = Math.max(1, Math.min(W - w - 1, x - w / 2)), by = Math.max(14, y - h - 3);
  g.fillStyle = "rgba(255,255,255,.95)"; g.strokeStyle = "#1f2a1c"; g.lineWidth = .3;
  g.beginPath(); g.roundRect ? g.roundRect(bx, by, w, h, 2) : g.rect(bx, by, w, h); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(Math.max(bx + 2, Math.min(bx + w - 2, x)) - 1.2, by + h); g.lineTo(x, by + h + 2.4); g.lineTo(Math.max(bx + 2, Math.min(bx + w - 2, x)) + 1.2, by + h); g.fill();
  g.fillStyle = "#1f2a1c"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, bx + w / 2, by + h / 2 + .2, w - 2);
  g.restore();
}

// ---------- the simulation (fixed 60 Hz steps so a round replays the same on every phone) ----------
// cfg: {mode:"solo"|"party"|"watch", seed, level, deer:[{id,n,style,line}], replay:{shots,jukes,hits}}
function Sim(cfg){
  const R = rng(cfg.seed), S = this;
  S.cfg = cfg; S.tick = 0; S.ents = []; S.parts = []; S.pools = []; S.floats = []; S.shots = []; S.jukes = []; S.hits = [];
  S.wave = -1; S.shells = 0; S.gap = 60; S.done = false; S.score = 0; S.flash = 0; S.log = [];
  S.tally = [];   // solo: one entry per deer: null / "hit" / "miss"
  S.pts = {}; S.dodges = {}; S.waveKills = 0;
  const speedLv = lv => Math.min(26, 10 + 1.6 * (lv - 1));
  if(cfg.mode === "solo"){
    const lv = cfg.level;
    S.quota = Math.min(9, 5 + Math.ceil(lv / 2));
    S.waves = []; let n = 0;
    while(n < 10){ const c = Math.min(10 - n, lv >= 3 && R() < .45 ? 2 : 1); const w = []; for(let i = 0; i < c; i++) w.push(n++); S.waves.push(w); }
    S.garyWaves = new Set(); if(lv >= 2) S.waves.forEach((w, i) => { if(i > 0 && R() < .22) S.garyWaves.add(i); });
    S.tally = Array(10).fill(null);
    S.speed = speedLv(lv);
  } else {
    S.waves = [0, 1, 2]; S.alive = new Set(cfg.deer.map(d => d.id));
    cfg.deer.forEach(d => { S.pts[d.id] = 0; S.dodges[d.id] = 0; });
    S.hpts = 0;
  }
  S.startWave = () => {
    S.wave++; S.ents = [];
    S.pools = []; S.waveKills = 0; S.waveT = 0;
    if(S.wave >= S.waves.length){ S.done = true; return; }
    const make = (id, n, style, line, i) => {
      const fromLeft = R() < .5, z = .08 + R() * .84;
      return {id, n, kind:"deer", style, line, buck: R() < .4, x: fromLeft ? -12 : W + 12, z, tz: z, dir: fromLeft ? 1 : -1,
        delay: Math.round(i * (25 + R() * 45)), phase: R() * 6, hop: 0, hopV: 0, state:"wait", fallT:0, jukeT:0, pausedT:0, nextTurn: 40 + R() * 60,
        speed: 0, talkT: 0, talk: "", jukesLeft: 3, life: 0};
    };
    if(cfg.mode === "solo"){
      const idx = S.waves[S.wave];
      idx.forEach((n, i) => { const st = ["zig", "sprint", "sneak"][Math.floor(R() * 3)]; const e = make("d" + n, "", st, null, i); e.slot = n; e.speed = S.speed * (st === "sprint" ? 1.25 : st === "sneak" ? .8 : 1) * (.9 + R() * .2); S.ents.push(e); });
      S.shells = 3;
      if(S.garyWaves.has(S.wave)){
        const fromLeft = R() < .5;
        S.ents.push({id:"gary", kind:"gary", x: fromLeft ? -8 : W + 8, z: .25 + R() * .4, dir: fromLeft ? 1 : -1, delay: 40 + Math.round(R() * 80), state:"wait", phase:0, speed:6, fallT:0, talkT:0, talk:"", hop:0, life:0});
      }
    } else {
      let i = 0;
      for(const d of cfg.deer){
        if(!S.alive.has(d.id)) continue;
        const e = make(d.id, d.n, d.style || "zig", d.line, i++);
        e.speed = 13 * (e.style === "sprint" ? 1.3 : e.style === "sneak" ? .78 : 1) * (.95 + R() * .1); e.buck = true;
        if(e.style === "sneak") e.tz = e.z = .78 + R() * .2;   // sneaky ones hug the bushes
        S.ents.push(e);
      }
      S.shells = Math.max(2, i + 1);
      if(!i){ S.done = true; return; }
    }
  };
  const say = (e, text, ticks) => { if(text){ e.talk = text; e.talkT = ticks || 110; } };
  S.say = say;
  S.step = () => {
    S.tick++;
    if(S.flash > 0) S.flash--;
    if(S.done){ stepFx(); for(const e of S.ents) if(e.state === "dead") e.fallT += DT; return; }
    if(S.gap > 0){ if(--S.gap === 0) S.startWave(); stepFx(); return; }
    S.waveT++;
    let active = 0;
    for(const e of S.ents){
      if(e.talkT > 0) e.talkT--;
      if(e.state === "wait"){ if(--e.delay <= 0){ e.state = e.kind === "gary" ? "walk" : "run"; say(e, e.kind === "gary" ? pick(LINES.gary) : (e.line || null), 120); } active++; continue; }
      if(e.state === "dead"){ e.fallT += DT; continue; }
      if(e.state === "gone") continue;
      active++; e.life++;
      if(e.kind === "gary"){
        if(e.state === "stomp"){ e.fallT += DT; e.x += e.dir * 14 * DT; e.phase += .5; }
        else { e.x += e.dir * e.speed * DT; e.phase += .18; }
        if(e.x < -14 || e.x > W + 14) e.state = "gone";
        continue;
      }
      // deer
      let v = e.speed;
      if(e.state === "bolt") v *= 1.9;
      if(e.jukeT > 0){ e.jukeT--; v *= 1.8; }
      if(e.style === "sneak" && e.state === "run"){
        if(e.pausedT > 0){ e.pausedT--; v = 0; }
        else if(R() < .012) e.pausedT = 30 + Math.floor(R() * 40);
      }
      if(e.style === "zig" || e.state === "bolt"){
        if(--e.nextTurn <= 0){ e.tz = Math.max(.05, Math.min(.98, e.z + (R() - .5) * .7)); e.nextTurn = 35 + R() * 50; }
        e.z += (e.tz - e.z) * .04;
      }
      if(e.style === "sprint" && e.hop <= 0 && R() < .03) e.hopV = 14 + R() * 8;
      if(e.hopV || e.hop > 0){ e.hop += e.hopV * DT; e.hopV -= 60 * DT; if(e.hop <= 0){ e.hop = 0; e.hopV = 0; } }
      e.x += e.dir * v * DT; e.phase += v ? .12 + v * .012 : 0;
      // bounce off an edge once they've been on the field a while, unless they're bolting
      if(e.state === "run" && e.life > 60 && (e.x < 4 && e.dir < 0 || e.x > W - 4 && e.dir > 0) && e.life < 260) e.dir *= -1;
      if(e.state === "run" && e.life > 600) bolt(e);
      if(e.x < -14 || e.x > W + 14){ e.state = "gone"; escaped(e); }
    }
    if(S.shells <= 0) for(const e of S.ents) if(e.kind === "deer" && (e.state === "run" || e.state === "wait")) bolt(e, true);
    stepFx();
    if(!active) endWave();
  };
  function bolt(e, laugh){
    if(e.state === "wait"){ e.state = "gone"; escaped(e); return; }
    e.state = "bolt"; e.pausedT = 0; e.dir = e.x < W / 2 ? -1 : 1;
    if(laugh) say(e, pick(LINES.escape), 90);
  }
  function escaped(e){
    if(e.kind !== "deer") return;
    if(S.cfg.mode === "solo"){ S.tally[e.slot] = "miss"; }
    else if(S.pts[e.id] != null) S.pts[e.id] += 100;
  }
  function endWave(){
    if(S.cfg.mode !== "solo" && S.waveKills && S.waveKills === S.ents.filter(e => e.kind === "deer").length) S.hpts += 200;
    S.gap = 70;
    if(S.wave + 1 >= S.waves.length){ S.done = true; S.gap = 0; }
  }
  function stepFx(){
    for(const p of S.parts){ p.x += p.vx * DT; p.y += p.vy * DT; p.vy += 70 * DT; p.l--; if(p.y > p.gy){ p.l = 0; S.pools.push({x:p.x, y:p.gy, r:.5 + Math.random() * .8}); } }
    S.parts = S.parts.filter(p => p.l > 0);
    for(const f of S.floats){ f.y -= 6 * DT; f.l--; }
    S.floats = S.floats.filter(f => f.l > 0);
    if(S.pools.length > 160) S.pools.splice(0, S.pools.length - 160);
  }
  function blood(e){
    const s = scaleAt(e.z), cx = e.x, cy = groundY(e.z) - 8 * s - e.hop, gy = groundY(e.z) + .5;
    for(let i = 0; i < 26; i++){
      const a = Math.random() * Math.PI * 2, sp = 6 + Math.random() * 22;
      S.parts.push({x:cx, y:cy, vx:Math.cos(a) * sp, vy:Math.sin(a) * sp - 12, l:50 + Math.random() * 30, gy: gy + Math.random() * 2, r:.35 + Math.random() * .5 * s});
    }
  }
  S.kill = (e) => {
    e.state = "dead"; e.fallT = 0; e.hop = 0; e.hopV = 0; blood(e); say(e, pick(LINES.hit), 130); S.waveKills++;
    if(S.cfg.mode === "solo"){
      S.tally[e.slot] = "hit"; const p = 100 * S.cfg.level + (e.buck ? 50 * S.cfg.level : 0); S.score += p;
      S.floats.push({x:e.x, y:groundY(e.z) - 16, t:"+" + p, l:60});
    } else { S.alive.delete(e.id); S.hpts += 100; S.floats.push({x:e.x, y:groundY(e.z) - 16, t:"+100", l:60}); }
  };
  // where a shot lands; force = the list of deer the hunter hit at this tick (for replays)
  S.shoot = (x, y, force) => {
    if(S.done || S.gap > 0 || S.shells <= 0) return null;
    S.shells--; S.flash = 4; S.shots.push([S.tick, +x.toFixed(1), +y.toFixed(1)]);
    S.floats.push({x, y, t:"✕", l:16, mark:true});
    const live = S.ents.filter(e => e.state === "run" || e.state === "bolt" || e.state === "walk").sort((a, b) => b.z - a.z);
    let target = null;
    if(force){ target = live.find(e => force.includes(e.id)) || null; }
    else if(!inBush(x, y)){
      for(const e of live){
        const s = scaleAt(e.z), gy = groundY(e.z) - e.hop;
        if(e.kind === "gary"){ if(Math.abs(x - e.x) < 3.4 * s && y < gy + 1 && y > gy - 21 * s) { target = e; break; } continue; }
        const bx = e.x, by = gy - 8.2 * s, hx = e.x + e.dir * 9.5 * s, hy = gy - 14.6 * s;
        if(((x - bx) / (7.6 * s)) ** 2 + ((y - by) / (4.4 * s)) ** 2 < 1 || Math.hypot(x - hx, y - hy) < 3.4 * s){ target = e; break; }
      }
    }
    if(target){
      if(target.kind === "gary"){
        target.state = "stomp"; target.hatOff = true; target.fallT = 0; target.dir = target.x < W / 2 ? -1 : 1; say(target, pick(LINES.garyHit), 140);
        const p = 300 * S.cfg.level; S.score = Math.max(0, S.score - p); S.floats.push({x:target.x, y:groundY(target.z) + 3, t:"−" + p, l:70, bad:true});
      } else { S.kill(target); S.hits.push([target.id, S.tick]); }
    } else {
      if(inBush(x, y)) S.floats.push({x, y: y - 4, t: pick(LINES.shrub), l:70, small:true});
      // near misses: deer that dodge get points (party) and something to say
      for(const e of live){
        if(e.kind !== "deer") continue;
        const s = scaleAt(e.z), d = Math.hypot(x - e.x, y - (groundY(e.z) - 9 * s - e.hop));
        if(d < 14 * s){ if(S.dodges[e.id] != null){ S.dodges[e.id]++; S.pts[e.id] += 25; } if(!(e.talkT > 40)) say(e, pick(LINES.dodge), 70); }
      }
    }
    return target;
  };
  S.juke = (id) => {
    const e = S.ents.find(x => x.id === id && (x.state === "run" || x.state === "bolt"));
    if(!e || e.jukesLeft <= 0) return false;
    e.jukesLeft--; e.jukeT = 36; e.dir *= -1; e.pausedT = 0; e.hopV = 18; e.tz = Math.max(.05, Math.min(.98, e.z + (e.z > .5 ? -.35 : .35)));
    S.jukes.push([id, S.tick]); return true;
  };
}
function render(S, opts){
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(bg, 0, 0);
  ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
  if(!S) { drawBushes(ctx); return; }
  for(const p of S.pools){ ctx.fillStyle = "rgba(120,0,0,.85)"; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.6, p.r * .6, 0, 0, Math.PI * 2); ctx.fill(); }
  const order = S.ents.filter(e => e.state !== "wait" && e.state !== "gone").sort((a, b) => a.z - b.z);
  for(const e of order) e.kind === "gary" ? drawGary(ctx, e) : drawDeer(ctx, e, S.tick);
  for(const p of S.parts){ ctx.fillStyle = "#b71c1c"; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
  drawBushes(ctx);
  // names (party) and speech
  for(const e of order){
    const s = scaleAt(e.z), top = groundY(e.z) - e.hop - (e.kind === "gary" ? 23 : 18) * s;
    if(e.n && e.state !== "dead" || e.kind === "gary"){
      const label = e.kind === "gary" ? "Uncle Gary" : e.n + (opts && opts.me === e.id ? " (you)" : "");
      ctx.font = "800 2.8px system-ui,sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = .6; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.fillStyle = opts && opts.me === e.id ? "#ffcc80" : "#fff";
      ctx.strokeText(label, e.x, top - 1); ctx.fillText(label, e.x, top - 1);
    }
    if(e.talkT > 0 && e.talk) bubble(ctx, e.x, top - 3.5, e.talk);
  }
  for(const f of S.floats){
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if(f.mark){ ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = .5; ctx.beginPath(); ctx.arc(f.x, f.y, 2.5 + (16 - f.l) * .15, 0, Math.PI * 2); ctx.stroke(); continue; }
    ctx.font = (f.small ? "700 3px " : "900 4.4px ") + "system-ui,sans-serif"; ctx.lineWidth = .7; ctx.strokeStyle = "rgba(0,0,0,.7)";
    ctx.fillStyle = f.bad ? "#ff8a65" : f.small ? "#fff" : "#ffd54f"; ctx.strokeText(f.t, f.x, f.y); ctx.fillText(f.t, f.x, f.y);
  }
  if(S.flash > 0){ ctx.fillStyle = "rgba(255,255,240," + S.flash * .09 + ")"; ctx.fillRect(0, 0, W, H); }
}

// ---------- sound (made on the fly, nothing to download) ----------
let actx = null, muted = ls.get("deerMute", false);
function bang(){
  if(muted) return;
  try{
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if(actx.state === "suspended") actx.resume();
    const n = actx.sampleRate * .5, buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
    for(let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.5);
    const src = actx.createBufferSource(), f = actx.createBiquadFilter(), gn = actx.createGain();
    f.type = "lowpass"; f.frequency.value = 1400; gn.gain.value = .9;
    src.buffer = buf; src.connect(f); f.connect(gn); gn.connect(actx.destination); src.start();
  }catch(e){}
  try{ navigator.vibrate && navigator.vibrate(30); }catch(e){}
}
$("gmSnd").textContent = muted ? "🔇" : "🔊";
$("gmSnd").onclick = () => { muted = !muted; ls.set("deerMute", muted); $("gmSnd").textContent = muted ? "🔇" : "🔊"; };

// ---------- running state ----------
let sim = null, mode = "menu", loopOn = false, acc = 0, lastT = 0, level = 1, total = 0, onDone = null, replay = null, myDeer = null;
function hud(){
  const S = sim;
  $("gmScore").innerHTML = "<small>Score</small>" + (mode === "solo" ? total + (S ? S.score : 0) : mode === "hunt" && S ? S.hpts : party_.myPts());
  $("gmLevel").textContent = mode === "solo" ? "Level " + level : mode === "hunt" ? "You're the hunter" : mode === "deer" ? "You're a deer" : mode === "watch" ? "Replay" : "";
  $("gmLevel").hidden = !$("gmLevel").textContent;
  const sh = $("gmShells"), ta = $("gmTally");
  const showSh = S && (mode === "solo" || mode === "hunt" || mode === "watch");
  sh.hidden = !showSh; ta.hidden = !(S && mode === "solo");
  if(showSh){ const max = mode === "solo" ? 3 : Math.max(S.shells, sh.childElementCount, 2); let h = ""; for(let i = 0; i < max; i++) h += '<span class="' + (i < S.shells ? "" : "used") + '"></span>'; if(sh.innerHTML !== h) sh.innerHTML = h; }
  if(S && mode === "solo"){ let h = ""; S.tally.forEach((t, i) => { h += '<i class="' + (t || "") + (i < S.quota ? " need" : "") + '"></i>'; }); if(ta.innerHTML !== h) ta.innerHTML = h; }
}
function frame(t){
  if(!loopOn) return;
  const dt = Math.min(.25, (t - (lastT || t)) / 1000); lastT = t; acc += dt;
  while(acc >= DT){
    acc -= DT;
    if(sim && sim.done){ sim.step(); continue; }
    if(sim){
      sim.step();
      if(replay){ for(const s of replay.shots) if(s[0] === sim.tick){ bang(); sim.shoot(s[1], s[2], replay.hits.filter(h => h[1] === s[0]).map(h => h[0])); }
                  for(const j of replay.jukes) if(j[1] === sim.tick) sim.juke(j[0]); }
      if(pendingJukes.length && mode === "hunt"){ for(const id of pendingJukes.splice(0)) sim.juke(id); }
      if(sim.done && onDone){ const f = onDone; onDone = null; setTimeout(f, 700); }
    }
  }
  render(sim, {me: myDeer});
  hud();
  requestAnimationFrame(frame);
}
function startLoop(){ if(loopOn) return; loopOn = true; lastT = 0; requestAnimationFrame(frame); }

cv.addEventListener("pointerdown", ev => {
  if(!sim || replay || !(mode === "solo" || mode === "hunt")) return;
  const r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) / k, y = (ev.clientY - r.top) / k;
  if(sim.done || sim.gap > 0 || sim.shells <= 0) return;
  bang(); sim.shoot(x, y);
});

function show(html){ card.innerHTML = html; scr.hidden = false; card.scrollTop = 0; }
function hideScr(){ scr.hidden = true; }
function toast(html, ms){
  const t = document.createElement("div"); t.className = "gm-toast"; t.innerHTML = html; root.appendChild(t);
  if(ms) setTimeout(() => t.remove(), ms); return t;
}

// ---------- solo ----------
function soloStart(lv){
  mode = "solo"; level = lv; replay = null; myDeer = null; juke.hidden = true;
  if(lv === 1) total = 0;
  sim = new Sim({mode:"solo", seed: (Math.random() * 4294967296) >>> 0, level: lv});
  hideScr();
  const q = sim.quota;
  const t = toast("Level " + lv + " — bag " + q + " of 10 · watch out for Uncle Gary" + (lv >= 2 ? "" : "… eventually"), 2600);
  onDone = () => soloEnd();
}
function soloEnd(){
  const S = sim, hits = S.tally.filter(x => x === "hit").length;
  if(hits >= S.quota){
    let bonus = hits === 10 ? 1000 * level : 0;
    total += S.score + bonus; S.score = 0;
    show(`<h2>Level ${level} cleared</h2><p>${hits} of 10 bagged.${bonus ? " <b>Perfect! +" + bonus + "</b>" : ""}</p>
      <p class="sub">${esc(pick(LINES.pass))}</p><p><b>Score: ${total}</b></p>
      <button class="gb go" id="gNext">Level ${level + 1}</button><button class="gb alt" id="gQuit">Back to camp</button>`);
    $("gNext").onclick = () => soloStart(level + 1);
    $("gQuit").onclick = () => gameOver(true);
  } else { total += S.score; S.score = 0; gameOver(false, hits, S.quota); }
}
function gameOver(quit, hits, quota){
  const list = ls.get("deerHi", []);
  const name = ls.get("deerName", "") || (party_.me().n || "");
  const qualifies = total > 0 && (list.length < 10 || total > list[list.length - 1].s);
  show(`<h2>${quit ? "Packed it in" : "Season's over"}</h2>
    ${quit ? "" : `<p>Only ${hits} of 10 — you needed ${quota}. ${esc(pick(LINES.fail))}</p>`}
    <p><b>Final score: ${total}</b> · reached level ${level}</p>
    ${qualifies ? `<h3>New high score — your name</h3><input id="gName" maxlength="16" value="${esc(name)}" placeholder="Your name">` : ""}
    <button class="gb go" id="gAgain">Play again</button><button class="gb alt" id="gHome">Main menu</button>`);
  const save = () => {
    if(!qualifies) return;
    const n = ($("gName").value.trim() || "Hunter").slice(0, 16); ls.set("deerName", n);
    list.push({n, s: total, l: level, d: Date.now()}); list.sort((a, b) => b.s - a.s); ls.set("deerHi", list.slice(0, 10));
    total = 0;
  };
  $("gAgain").onclick = () => { save(); soloStart(1); };
  $("gHome").onclick = () => { save(); menu(); };
}
function highScores(){
  const list = ls.get("deerHi", []);
  show(`<h2>Trophy wall</h2>${list.length ? `<table>${list.map((x, i) => `<tr><td>${i + 1}. ${esc(x.n)}</td><td class="sub">Lv ${x.l}</td><td class="n">${x.s}</td></tr>`).join("")}</table>` : `<p class="sub">Nothing on the wall yet. The deer are thrilled.</p>`}
    <button class="gb alt" id="gBack">Back</button>`);
  $("gBack").onclick = menu;
}

// ---------- menu ----------
function menu(){
  mode = "menu"; sim = null; replay = null; myDeer = null; juke.hidden = true; onDone = null;
  if(mp.inLobby) mpBye();
  const inParty = !!party_.me().code;
  show(`<h1>OH DEER!</h1>
    <p class="sub">For when the real ones won't show up. Tap to shoot. Don't shoot Uncle Gary.</p>
    <button class="gb go" id="gSolo">Hunt solo</button>
    <button class="gb" id="gParty">${inParty ? "Play with the party" : "Play with the party (join one first)"}</button>
    <button class="gb alt" id="gHi">Trophy wall</button>
    <p class="sub" style="margin-top:12px">Party play: one hunter, everyone else is a deer. Drop in or out any time — the best deer each round becomes the next hunter.</p>`);
  $("gSolo").onclick = () => soloStart(1);
  $("gParty").onclick = () => inParty ? mpEnter() : (closeGame(), document.getElementById("party").click());
  $("gHi").onclick = highScores;
}

// ---------- party play ----------
const party_ = {
  ok: () => typeof party !== "undefined" && party.game,
  me(){ return this.ok() ? party.game.me() : {id:"", n:"", code:""}; },
  // the free relay sometimes says "slow down": the messages that matter get a couple of retries
  send(o, tries){
    if(!this.ok()) return Promise.resolve();
    tries = tries == null ? (o.g === "juke" || o.g === "here" ? 1 : 3) : tries;
    return party.game.send(o).catch(() => tries > 1 ? new Promise(r => setTimeout(r, 3000)).then(() => this.send(o, tries - 1))
      : (o.g !== "here" && o.g !== "bye" && toast("No signal — that didn't send.", 2200)));
  },
  board(){ return ls.get("deerBoard:" + this.me().code, {}); },
  saveBoard(b){ ls.set("deerBoard:" + this.me().code, b); },
  myPts(){ const b = this.board()[this.me().id]; return b ? b.pts : 0; }
};
const mp = {inLobby:false, players:{}, hunter:null, round:null, plan: ls.get("deerPlan", {style:"zig", line:""}), timer:null};
const pendingJukes = [];
const TOO_OLD = 120000, gLog = [];
function present(){
  const now = Date.now(), me = party_.me(), out = {};
  out[me.id] = {n: me.n || "You", seen: now};
  for(const id in mp.players) if(now - mp.players[id].seen < 15 * 60000) out[id] = mp.players[id];
  return out;
}
function currentHunter(){
  const p = present(), ids = Object.keys(p).sort();
  if(mp.hunter && p[mp.hunter]) return mp.hunter;
  return ids[0];
}
function mpEnter(){
  mp.inLobby = true; mode = "lobby"; sim = null; replay = null; juke.hidden = true;
  party_.send({g:"hi"});
  lobby();
}
function mpBye(){ mp.inLobby = false; party_.send({g:"bye"}); }
function lobby(note){
  if(!mp.inLobby) return;
  mode = "lobby"; sim = null; replay = null; myDeer = null; juke.hidden = true;
  const me = party_.me(), p = present(), h = currentHunter(), b = party_.board();
  const ids = Object.keys(p).sort((a, x) => (b[x] ? b[x].pts : 0) - (b[a] ? b[a].pts : 0));
  const deerCount = ids.filter(id => id !== h).length;
  const rows = ids.map(id => `<tr class="${id === me.id ? "me" : ""}"><td>${id === h ? "🎯" : "🦌"} ${esc(p[id].n || "Someone")}${id === me.id ? " (you)" : ""}</td><td class="n">${b[id] ? b[id].pts : 0}</td></tr>`).join("");
  const iAmHunter = h === me.id;
  show(`<h2>Hunting party</h2>
    ${note ? `<p><b>${note}</b></p>` : ""}
    <table>${rows}</table>
    <p class="sub">${ids.length < 2 ? "Just you so far — when someone else opens the game they'll show up here." : "Points carry over between rounds while the party lasts."}</p>
    ${iAmHunter ? `<button class="gb go" id="gStart" ${deerCount ? "" : "disabled"}>Start round — you're the hunter</button>`
      : `<p><b>${esc((p[h] || {}).n || "Someone")} is the hunter.</b> Waiting for them to start…</p>
         <h3>How you run</h3><div class="gm-chips">${Object.keys(STYLES).map(s => `<button data-s="${s}" class="${mp.plan.style === s ? "on" : ""}">${STYLES[s]}</button>`).join("")}</div>
         <h3>Your catchphrase</h3><select id="gLine"><option value="">Surprise me</option>${LINES.enter.map(l => `<option ${mp.plan.line === l ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`}
    <button class="gb alt" id="gSoloW">${iAmHunter && !deerCount ? "Hunt solo" : "Hunt solo while you wait"}</button>
    <button class="gb alt" id="gLeave">Leave the game</button>`);
  if(iAmHunter){ $("gStart").onclick = mpStartRound; }
  else {
    card.querySelectorAll(".gm-chips button").forEach(bt => bt.onclick = () => { mp.plan.style = bt.dataset.s; ls.set("deerPlan", mp.plan); lobby(note); });
    $("gLine").onchange = e => { mp.plan.line = e.target.value; ls.set("deerPlan", mp.plan); };
  }
  $("gSoloW").onclick = () => soloStart(1);
  $("gLeave").onclick = () => { mpBye(); menu(); };
}
function myPlan(){ return {style: mp.plan.style || "zig", line: mp.plan.line || pick(LINES.enter)}; }
async function mpStartRound(){
  const me = party_.me(), p = present();
  const deer = Object.keys(p).filter(id => id !== me.id).map(id => ({id, n:(p[id].n || "Someone").slice(0, 16)}));
  if(!deer.length) return;
  const r = Date.now().toString(36), seed = (Math.random() * 4294967296) >>> 0, wait = 7000;
  mp.round = {r, seed, deer, plans:{}, hunter: me.id};
  await party_.send({g:"round", r, seed, in: wait, deer});
  runHunter(wait);
}
function countdown(ms, label, then){
  const t0 = Date.now();
  const tick = () => {
    if(mode !== label.mode) return;
    const left = Math.ceil((ms - (Date.now() - t0)) / 1000);
    if(left <= 0){ hideScr(); then(); return; }
    show(`<h2>${label.title}</h2><p style="font:900 64px system-ui;text-align:center;margin:8px 0">${left}</p><p class="sub">${label.sub}</p>`);
    mp.timer = setTimeout(tick, 250);
  };
  clearTimeout(mp.timer); tick();
}
function runHunter(wait){
  mode = "hunt"; myDeer = null; replay = null; juke.hidden = true; sim = null;
  countdown(wait, {mode:"hunt", title:"Get ready, hunter", sub:"Three waves. Every deer is a real person. They can juke. Don't hit Gary."}, () => {
    const R = mp.round;
    const deer = R.deer.map(d => { const pl = R.plans[d.id] || {style: ["zig", "sprint", "sneak"][Math.floor(Math.random() * 3)], line: pick(LINES.enter)}; return {id:d.id, n:d.n, style:pl.style, line:pl.line}; });
    R.used = deer;
    sim = new Sim({mode:"party", seed:R.seed, level:1, deer});
    onDone = hunterDone;
  });
}
function hunterDone(){
  const S = sim, R = mp.round; if(!R) return;
  const pts = {}; for(const d of R.used) pts[d.id] = S.pts[d.id] || 0;
  if(R.used.every(d => !S.alive.has(d.id))) {} // clean sweep
  const ranked = R.used.slice().sort((a, b) => (pts[b.id] - pts[a.id]) || ((S.dodges[b.id] || 0) - (S.dodges[a.id] || 0)) || (a.id < b.id ? -1 : 1));
  const next = ranked.length ? ranked[0].id : party_.me().id;
  const res = {g:"res", r:R.r, seed:R.seed, deer:R.used.map(d => [d.id, d.n, d.style, d.line]), shots:S.shots, jukes:S.jukes, hits:S.hits, pts, hp:S.hpts, next};
  party_.send(res);
  applyResult(res, party_.me().id, party_.me().n || "You");
}
function applyResult(res, hunterId, hunterName){
  const b = party_.board();
  const add = (id, n, p, f) => { const x = b[id] = b[id] || {n, pts:0, hunts:0, kills:0, survived:0}; x.n = n || x.n; x.pts += p; if(f) f(x); };
  add(hunterId, hunterName, res.hp || 0, x => { x.hunts++; x.kills += (res.hits || []).length; });
  for(const [id, n] of res.deer) add(id, n, (res.pts || {})[id] || 0, x => { if(!(res.hits || []).some(h => h[0] === id)) x.survived++; });
  party_.saveBoard(b);
  mp.hunter = res.next; mp.lastRes = Object.assign({hunterId, hunterName}, res); mp.round = null;
  resultScreen();
}
function resultScreen(){
  const res = mp.lastRes, me = party_.me(), b = party_.board(); if(!res) return;
  mode = "result"; juke.hidden = true;
  const hit = id => (res.hits || []).find(h => h[0] === id);
  const rows = res.deer.slice().sort((a, x) => (res.pts[x[0]] || 0) - (res.pts[a[0]] || 0)).map(d =>
    `<tr class="${d[0] === me.id ? "me" : ""}"><td>${hit(d[0]) ? "💀" : "🦌"} ${esc(d[1])}</td><td class="sub">${hit(d[0]) ? "got clipped" : "made it"}</td><td class="n">+${res.pts[d[0]] || 0}</td></tr>`).join("");
  const nextName = res.next === me.id ? "You" : esc((res.deer.find(d => d[0] === res.next) || [0, res.hunterName])[1]);
  const board = Object.entries(b).sort((a, x) => x[1].pts - a[1].pts).map(([id, x]) => `<tr class="${id === me.id ? "me" : ""}"><td>${esc(x.n)}</td><td class="sub">${x.kills} bagged · ${x.survived} escapes</td><td class="n">${x.pts}</td></tr>`).join("");
  show(`<h2>Round over</h2>
    <p>🎯 ${esc(res.hunterId === me.id ? "You" : res.hunterName)} bagged ${(res.hits || []).length} of ${res.deer.length} · +${res.hp || 0}</p>
    <table>${rows}</table>
    <p><b>${nextName} ${res.next === me.id ? "are" : "is"} the next hunter</b> — best deer of the round.</p>
    <h3>Scoreboard</h3><table>${board}</table>
    <button class="gb go" id="gReplay">Watch the replay</button><button class="gb alt" id="gLobby">Back to the party</button>`);
  $("gReplay").onclick = () => watchReplay(res);
  $("gLobby").onclick = () => lobby();
}
function watchReplay(res){
  mode = "watch"; hideScr();
  const deer = res.deer.map(d => ({id:d[0], n:d[1], style:d[2], line:d[3]}));
  replay = {shots: res.shots || [], jukes: res.jukes || [], hits: res.hits || []};
  myDeer = party_.me().id;
  sim = new Sim({mode:"party", seed:res.seed, level:1, deer});
  onDone = () => { replay = null; resultScreen(); };
}
// a deer's own view: their deer runs live and they get three jukes; the hunter's shots show up in the replay afterwards
function runDeer(m, delay){
  const me = party_.me();
  mode = "deer"; replay = null; sim = null; myDeer = me.id;
  const plan = myPlan();
  party_.send({g:"plan", r:m.r, style:plan.style, line:plan.line});
  countdown(delay, {mode:"deer", title:"You're a deer 🦌", sub:"Run! Tap JUKE to reverse and leap (3 per round). " + esc(m.hn || "The hunter") + "'s shots show up in the replay."}, () => {
    const deer = m.deer.map(d => d.id === me.id ? {id:d.id, n:d.n, style:plan.style, line:plan.line} : {id:d.id, n:d.n, style:"zig", line:null});
    sim = new Sim({mode:"party", seed:m.seed, level:1, deer});
    juke.hidden = false; jukeLabel();
    onDone = () => { juke.hidden = true; show(`<h2>Phew…</h2><p>Waiting for the hunter's tally…</p><p class="sub">If they've lost signal this can take a bit.</p><button class="gb alt" id="gLobby">Back to the party</button>`); $("gLobby").onclick = () => lobby(); };
  });
  clearTimeout(mp.wait); mp.wait = setTimeout(() => { if(mode === "deer" || (mode === "result" && !mp.lastRes)) lobby("The hunter went quiet (no signal?). Round called off."); }, delay + 90000);
}
function jukeLabel(){
  const e = sim && sim.ents.find(x => x.id === myDeer);
  const left = e ? e.jukesLeft : 3;
  juke.innerHTML = "JUKE!<small>" + left + " left</small>"; juke.disabled = !e || left <= 0 || !(e.state === "run" || e.state === "bolt");
}
juke.addEventListener("pointerdown", ev => {
  ev.stopPropagation();
  if(mode !== "deer" || !sim) return;
  if(sim.juke(myDeer)){ party_.send({g:"juke", r: mp.deerRound}); }
  jukeLabel();
});
setInterval(() => { if(mode === "deer" && !juke.hidden) jukeLabel(); }, 300);

function onGame(m){
  if(!m || !m.g || !m.id) return;
  gLog.push([Date.now(), m.g, m.t]); if(gLog.length > 50) gLog.shift();
  if(Date.now() - (m.t || 0) > TOO_OLD) return;   // stale catch-up from the relay
  const n = String(m.n || "Someone").slice(0, 16);
  if(m.g === "bye"){ delete mp.players[m.id]; if(mode === "lobby") lobby(); return; }
  mp.players[m.id] = {n, seen: Date.now()};
  if(!mp.inLobby && m.g !== "res") return;
  if(m.g === "hi"){
    if(mp.hunter == null && m.h) mp.hunter = m.h;
    setTimeout(() => party_.send({g:"here", h: mp.hunter || undefined}), 400 + Math.random() * 1800);
    if(mode === "lobby") lobby();
  } else if(m.g === "here"){
    if(mp.hunter == null && m.h) mp.hunter = m.h;
    if(mode === "lobby") lobby();
  } else if(m.g === "round"){
    mp.hunter = m.id;
    if(!Array.isArray(m.deer) || !m.deer.some(d => d.id === party_.me().id)) return;
    const delay = Math.max(1500, Math.min(10000, (m.in || 7000) - 600));
    mp.deerRound = m.r;
    m.hn = n;
    if(mode === "solo"){
      const t = toast("🦌 " + esc(n) + " is starting a round — you're a deer! <button>Run!</button>", 5000);
      t.querySelector("button").onclick = () => { t.remove(); runDeer(m, Math.max(1200, delay - 1500)); };
      return;
    }
    runDeer(m, delay);
  } else if(m.g === "plan"){
    if(mp.round && m.r === mp.round.r && mode === "hunt" && !sim){
      mp.round.plans[m.id] = {style: STYLES[m.style] ? m.style : "zig", line: typeof m.line === "string" ? m.line.slice(0, 60) : ""};
    }
  } else if(m.g === "juke"){
    if(mode === "hunt" && sim && mp.round && m.r === mp.round.r) pendingJukes.push(m.id);
  } else if(m.g === "res"){
    if(!Array.isArray(m.deer)) return;
    clearTimeout(mp.wait);
    // only take it in if we were part of that round or are sitting in the lobby
    const mine = m.deer.some(d => d[0] === party_.me().id);
    if(!mp.inLobby && !mine) return;
    const busySolo = mode === "solo";
    const shots = (m.shots || []).filter(s => Array.isArray(s) && s.length === 3).slice(0, 60);
    const res = {g:"res", r:m.r, seed:m.seed >>> 0, deer:m.deer.slice(0, 20).map(d => [String(d[0]), String(d[1] || "Someone").slice(0, 16), STYLES[d[2]] ? d[2] : "zig", typeof d[3] === "string" ? d[3].slice(0, 60) : null]),
      shots, jukes:(m.jukes || []).slice(0, 80), hits:(m.hits || []).slice(0, 20), pts: Object.fromEntries(m.deer.slice(0, 20).map(d => [String(d[0]), Math.max(0, Math.min(5000, +((m.pts || {})[d[0]]) || 0))])), hp: +m.hp || 0, next: String(m.next || m.id)};
    if(busySolo){ toast("Round over — " + esc(n) + " posted the scores.", 2500); applyResultQuiet(res, m.id, n); return; }
    applyResult(res, m.id, n);
    if(mine && res.next === party_.me().id) toast("You're the hunter next! 🎯", 3000);
  }
}
function applyResultQuiet(res, hid, hn){ const keep = mode; applyResult(res, hid, hn); if(keep === "solo"){ mode = "solo"; hideScr(); } }

// ---------- open / close ----------
function openGame(){
  if(typeof setPanel === "function") setPanel("");
  const sh = document.getElementById("sheet"); if(sh) sh.hidden = true;
  const aim = document.getElementById("aimCancel"); if(aim && !document.getElementById("aimCard").hidden) aim.click();
  root.hidden = false; resize(); startLoop(); menu();
}
function closeGame(){
  if(mp.inLobby) mpBye();
  clearTimeout(mp.timer); clearTimeout(mp.wait);
  root.hidden = true; loopOn = false; sim = null; mode = "menu"; replay = null;
  root.querySelectorAll(".gm-toast").forEach(t => t.remove());
}
$("gmX").onclick = closeGame;
addEventListener("resize", () => { if(!root.hidden) resize(); });
document.getElementById("gameBtn").onclick = openGame;
if(typeof party !== "undefined" && party.game) party.game.hook(onGame);
addEventListener("pagehide", () => { if(mp.inLobby) mpBye(); });
window.ohDeer = {open: openGame, close: closeGame, _state: () => ({mode, sim, mp, log: gLog}), _solo: soloStart};   // handy for testing
})();
