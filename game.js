// "Oh Deer!" — the side game for slow days in the stand.
// Solo: levels, like the old light-gun duck game but with deer (all original art, drawn on a canvas).
//   Head shots pay triple, heart shots double. Each level brings something new: Uncle Gary, critters you
//   shouldn't shoot, Cousin Darren stealing your deer, fog, a UFO after the deer, and something big in the treeline.
// Party: one hunter, everyone else is a deer; players drop in and out. The best deer of a round becomes the next hunter.
// Multiplayer messages ride the party's encrypted channel and are kept few (about 2 + 2 per deer per round).
// Completely silent — no sound, no vibration — so it never spooks real deer.
(() => {
"use strict";

// ---------- words ----------
const LINES = {
  enter: ["Oh deer, here we go!", "Doe-n't even think about it.", "I'm too young to be jerky!", "Your scope's crooked, bud.",
    "Buck around and find out.", "Hasta la venison, baby.", "Fawn-tastic morning, eh?", "Can't catch me, I'm the venison man!",
    "Double-double in the blind? Rookie.", "I've got places to be. Mostly the woods.", "Smells like bait pile and bad decisions.",
    "Is that a deer call or are you just lonely?", "I've seen better camo on a pumpkin.", "Nice tree stand. Did Gary build it?",
    "My cousin's a reindeer. He's got connections.", "Cardio day, boys!", "Antlers by Sobeys, legs by God.",
    "You'll never take my apples!", "I was here first. Like, ten thousand years first.", "Running late for the rut, 'scuse me!",
    "Whose truck's idling? Rude.", "You hunt like you text: slowly.", "I identify as a moose. Read the regs.",
    "Ever think about a nice tofu?", "Today's forecast: 100% chance of nope.", "Tell your wife I said hi."],
  hit: ["Tell my does I loved them…", "Worth it. That was good corn.", "Not the face!", "I regret nothing!", "Rest in venison.",
    "Avenge meeee…", "Tell Gary he owes me twenty.", "Ow. Rude.", "I see the light… is it a truck?", "Should've stayed in the cedar.",
    "Is this… the big bait pile in the sky?", "Delete my browser history!", "I left the stove on…", "Tell Bambi it's on him now.",
    "Make me into good sausage, at least.", "Clean shot. I'll allow it.", "Not before my morning salt lick…"],
  head: ["Right in the thinker!", "Didn't see that one coming. Literally.", "My beautiful antlers…", "That's gonna leave a mark."],
  heart: ["Straight through the ticker…", "You really know the way to my heart.", "My heart… it's not broken. It's GONE."],
  escape: ["Smell ya later!", "Catch me at the bait pile!", "Missed me, missed me!", "Try the next zone over!",
    "See ya in the freezer… NOT!", "Tag's still in your pocket, bud.", "Back to the swamp!", "Peace out, Elmer Fudd-ish!",
    "I'll send you a postcard from the clear-cut.", "That's what the scope's for, bud.", "Tell the truck I said bye!", "Freedom tastes like apples!"],
  dodge: ["Felt the breeze on that one!", "Too slow!", "Antler-ly close!", "Nice try, sharpshooter.", "Whoa! My tail!",
    "Missed by a mile, bud.", "Are you aiming with your eyes closed?", "I felt that in my soul.", "Ha! Matrix deer!"],
  gary: ["Just checkin' the stand, don't mind me!", "Anyone seen my thermos?", "Your mother says supper's at six!",
    "Don't mind me, just here for the view!", "Has anyone seen my good socks?", "Saw a big one by the brook! Or a stump.",
    "Who parked the truck in the ditch? …Oh, me.", "Brought molasses cookies! Don't shoot!", "Back in my day we hunted with a stick!",
    "Lost my glasses. Is that you, buddy?", "I'm just takin' a shortcut to the outhouse!", "Gonna be a cold one, eh?"],
  // Uncle Gary's ancient hunting wisdom, passed down from his father's father's slightly confused father
  wisdom: ["The deer appears the moment you unload. This is the oldest law.", "A buck in the truck is worth two in the alders.",
    "He who forgets the thermos shall know true suffering.", "A watched bait pile never gets eaten.",
    "The biggest buck walks by while you're peeing. So it was, so it shall be.", "Sit like the stump. Think like the stump. Become the stump. Then go home, you're cold.",
    "The wind knows where you are. And the wind is a snitch.", "When the squirrel is loud, the deer is laughing.",
    "In the woods, every twig is the LOUDEST twig.", "Thy scent goeth before thee. Especially after beans.",
    "The deer has four legs and no job. Thou shalt not outwait it.", "The ancients hunted without phones. They also died at thirty.",
    "Never argue with a moose. Or Nan.", "When the coffee is cold, the hunt is over.",
    "A truck that starts at minus twenty is a gift from the old gods.", "Beware the man who says 'I know a shortcut.' I am that man.",
    "Orange is the colour of wisdom. And of not getting shot.", "To find the deer, think like the deer: where are the apples, and where is Darren not?",
    "Many moons ago I missed a buck. I think about him still.", "The full moon feeds the deer and starves the hunter.",
    "A doe's snort is the forest saying 'busted, bud.'", "Patience, young one. Also, sandwiches.",
    "The fish that got away was smaller than the buck I missed. That's science.", "Every man's stand is drafty. This is the price of glory.",
    "Wise is the hunter who packs toilet paper. Wiser still, two rolls."],
  garyMore: ["Lovely morning for it!", "Psst! Deer went that way!", "My knees aren't what they used to be.", "Smells like snow!", "Anyone got a light?"],
  garyHit: ["HEY! Blaze orange, bud!", "I'M WEARING ORANGE!", "Ow! I'm telling your mother!", "That's it, you're out of the will!",
    "Ya hit my thermos! That was TEA!", "WHAT is the orange FOR then?!", "Right in the good jacket!", "I'm too old for this!"],
  garyAtv: ["Comin' through! No brakes!", "Wheee! Fuel light's on!", "Out of the way, I'm late for coffee!"],
  darren: ["Mine! Get yer own, bud!", "Ha! Too slow, cuz!", "That one's going on MY wall.", "Thanks for the warm-up, cuz!", "Darren strikes again!"],
  darrenPop: ["Mornin', cuz!", "Don't mind me!", "This is my spot, actually."],
  darrenHit: ["FRIENDLY FIRE! FRIENDLY FIRE!", "Ow! I'm telling Nan!", "Not the new camo!"],
  moose: ["No moose tag, bud!", "Do I LOOK like a deer?!", "The moose draw's in August, genius.", "I'm the size of a truck. How?!"],
  cow: ["Moo-rder!", "Farmer's gonna want a word.", "I'm a DAIRY cow!", "Udderly rude."],
  skunk: ["Oh, you're gonna regret that.", "Tomato juice is aisle four.", "Smell ya later. Literally."],
  porcupine: ["Ow! Quills out!", "That's a prickly situation.", "I'm not even edible, man!"],
  eagle: ["That's a federal offence, bud!", "PROTECTED SPECIES!", "Feathers everywhere! Rude!"],
  squatch: ["…Great. Now nobody'll believe you.", "*disappointed squatch noises*", "I'm calling my agent."],
  squatchGrab: ["*happy squatch noises*", "MINE. *grunt*", "Squatch hungry.", "*grabs deer, vanishes into folklore*"],
  squatchDeer: ["PUT ME DOWN, YOU BIG CARPET!", "Nobody's gonna believe this!", "Is this a hug? This feels like a hug."],
  truck: ["Road hunting's illegal, but so's my muffler!", "Got 'im! Throw it in the box!", "Hold my double-double!", "Tag? I'll get one later!"],
  truckIn: ["*country music intensifies*", "Slow down, slow down, I see one!", "Brake! BRAKE!"],
  doeHit: ["DOE! Buck season only, bud.", "No antlers, no shot. That's the rule.", "That's a doe. The officer saw that."],
  decoy: ["*plink* That's a decoy, bud.", "Plastic! Darren's laughing at you.", "You shot the decoy. Again."],
  boss: ["You'll never take me alive!", "I've been doing this since '87, kid.", "I am the woods.", "Ghost Buck doesn't do photos."],
  bossHit: ["Is that all you've got?", "Tis but a scratch!", "Now I'm angry.", "You'll need more than that."],
  mib: ["Nothing to see here.", "That was a weather balloon.", "You didn't see anything, bud.", "Swamp gas. Happens all the time.", "We'll take it from here, sir."],
  mibHit: ["You just shot a federal agent. Bold.", "That's going in your file.", "Sir. SIR. Put it down."],
  truckHit: ["MY TAILGATE!", "That's a brand new rust spot!", "I'm calling the RCMP! …wait, no I'm not."],
  beam: ["Not the probe again!", "Help! I've been chosen!", "Take Gary instead!", "I'm too delicious to go to space!", "Phone home? I don't HAVE a phone!"],
  ufoHit: ["Zorp! Abort mission!", "Glorp! We'll be back!", "Earthling fights back! Retreat!"],
  dnr: ["Conservation officer. Put it down, bud.", "That's three strikes. You're done for the season.", "Licence and registration. And your judgement.",
    "The Wildlife Act has a few words for you.", "Gary called it in. Of course he did."],
  strike: ["Strike one. Somebody's watching…", "Strike two. Hear that truck?"],
  shrub: ["That shrub had it coming.", "Got the bush. Great.", "Shrubbery: 0. You: still 0.", "The alders win again."],
  pass: ["Freezer's filling up.", "Venison secured.", "The deer are talking about you.", "Nan's making mincemeat."],
  fail: ["Freezer's still empty.", "The deer are laughing.", "Back to the bait pile, bud.", "Darren's never letting you live this down."]
};
const STYLES = {zig:"Zig-zagger", sprint:"Sprinter", sneak:"Sneaky"};
// each level adds something; from level 8 everything can turn up
const LEVELS = [
  {name:"Opening Morning", theme:"dawn", tip:"Head shots pay triple, heart shots double."},
  {name:"Uncle Gary's Out", theme:"morning", tip:"Don't shoot Uncle Gary. He's wearing orange for a reason."},
  {name:"Critter Country", theme:"gold", tip:"Skunks, porcupines and the neighbour's cow cost you points."},
  {name:"Cousin Darren Shows Up", theme:"dusk", tip:"Darren pops out of the bushes and he doesn't miss. Beat him to it. And no moose tag!"},
  {name:"Pea Soup Fog", theme:"morning", tip:"Fog rolls in, and so do road hunters in pickups. Bald eagles are protected — leave 'em be."},
  {name:"Strange Lights", theme:"night", tip:"Something's beaming up the deer. Shoot the saucer for a bonus."},
  {name:"Squatch Country", theme:"dusk", tip:"Golden bucks pay ×5. Something in the treeline grabs deer. Shoot the deer, not the legend."},
  {name:"Everything, Everywhere", theme:"gold", tip:"All of it. Good luck, bud."}
];
const MAX_LEVEL = 150;
// challenges that unlock as you go; once unlocked they come back mixed together, more of them at a time the further you get
const MODS = {
  bucks:  {at:9,  name:"Bucks Only", tip:"Antlerless deer are off limits. Shoot a doe and it's a strike."},
  wind:   {at:12, name:"Crosswind", tip:"Wind pushes your shot sideways, more on far targets. Watch the arrow and aim into it."},
  rain:   {at:15, name:"Downpour", tip:"Rain cuts visibility. Same rules, wetter socks."},
  snow:   {at:18, name:"First Snow", tip:"Fresh snow on the field. Cold fingers, easy tracking."},
  decoy:  {at:21, name:"Decoy Field", tip:"Darren set out plastic decoys. Shooting one wastes a bullet."},
  jitter: {at:28, name:"Coffee Jitters", tip:"Fourth double-double. Your shots wander a little."},
  last:   {at:32, name:"Last Light", tip:"Dusk. Deer don't hang around long before they bolt."},
  rut:    {at:36, name:"The Rut", tip:"Bucks are wild this week: faster, zig-zagging, doubling back."},
  spike:  {at:40, name:"Spikehorn Season", tip:"Young spikehorns: small, quick, and worth 50% more."},
  lean:   {at:45, name:"Lean Times", tip:"Ammo's tight: one bullet per deer, no spares."}
};
const BOSS_NAMES = {25:"The Ghost Buck", 50:"Ghost Buck Returns", 75:"Ghost Buck III: Antlers of Doom", 100:"The Hundredth Hunt", 125:"Ghost Buck: Final Rut", 150:"Legend of the Ghost Buck"};
const maxStrikesFor = lv => lv >= 110 ? 1 : lv >= 60 ? 2 : 3;   // shoot this many things that aren't deer and the conservation officer shows up
function levelConf(lv){
  lv = Math.max(1, Math.min(MAX_LEVEL, lv));
  const r = rng(lv * 7919 + 13), mods = new Set();
  const boss = lv % 25 === 0;
  const intro = Object.keys(MODS).find(k => MODS[k].at === lv);
  const unlocked = Object.keys(MODS).filter(k => MODS[k].at <= lv);
  if(intro) mods.add(intro);
  const extra = lv < 9 ? 0 : Math.min(unlocked.length, (intro ? 0 : 1) + Math.floor(lv / 30));
  const pool = unlocked.filter(k => k !== intro);
  for(let i = 0; i < extra && pool.length; i++) mods.add(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  if(mods.has("rain") && mods.has("snow")) mods.delete(r() < .5 ? "rain" : "snow");
  let name, tip;
  if(lv <= LEVELS.length){ name = LEVELS[lv - 1].name; tip = LEVELS[lv - 1].tip; }
  else if(boss){ name = BOSS_NAMES[lv]; tip = "The Ghost Buck is out there" + (lv === MAX_LEVEL ? " — and this time he's had five coffees." : ". It takes " + (lv === MAX_LEVEL ? 5 : 3) + " hits to bring him down. Bag him or the level's lost."); }
  else if(lv === 60){ name = "Two-Strike Rule"; tip = "The conservation officer's watching closer: two strikes and you're done."; }
  else if(lv === 110){ name = "One-Strike Rule"; tip = "Zero tolerance now. One wrong shot and the season's over."; }
  else if(intro){ name = MODS[intro].name; tip = MODS[intro].tip; }
  else { name = [...mods].map(k => MODS[k].name).join(" + ") || "Everything, Everywhere"; tip = "This one has: " + ([...mods].map(k => MODS[k].name.toLowerCase()).join(", ") || "a bit of everything") + "."; }
  const cycle = ["dawn", "morning", "gold", "dusk"];
  const theme = lv <= LEVELS.length ? LEVELS[lv - 1].theme : mods.has("snow") ? "snow" : mods.has("last") ? "dusk" : lv % 9 === 0 ? "night" : cycle[lv % 4];
  return {lv, name, tip, mods, boss, theme, maxStrikes: maxStrikesFor(lv)};
}
const lvInfo = levelConf;
const PENALTY = {doe:300, mib:800, truck:400, gary:300, darren:300, moose:400, cow:300, skunk:200, porcupine:150, eagle:500, squatch:1000};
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
.gm .gm-bot{position:absolute;left:0;right:0;bottom:0;padding:0 12px calc(10px + env(safe-area-inset-bottom,0px));display:flex;align-items:flex-end;gap:10px;pointer-events:none}
.gm .gm-box{background:rgba(0,0,0,.55);border-radius:12px;padding:6px 10px;font:700 12px system-ui,sans-serif;text-transform:uppercase;letter-spacing:.06em}
.gm .gm-shells span{display:inline-block;position:relative;width:7px;height:17px;margin:7px 5px 0 0;border-radius:1px 1px 1.5px 1.5px;background:linear-gradient(90deg,#a87a12,#f2cf5b 45%,#b8860b);vertical-align:middle}
.gm .gm-shells span::before{content:"";position:absolute;left:.5px;right:.5px;top:-8px;height:9px;border-radius:50% 50% 0 0 / 80% 80% 0 0;background:linear-gradient(90deg,#8a4a24,#d98a4e 45%,#9a5530)}
.gm .gm-shells span::after{content:"";position:absolute;left:-1px;right:-1px;bottom:1px;height:1.5px;background:#7a5a10}
.gm .gm-shells span.used{opacity:.18}
.gm .gm-tally{flex:1;display:flex;flex-wrap:wrap;gap:3px;align-items:center}
.gm .gm-tally i{width:14px;height:10px;border-radius:5px;background:#e9e2cf;opacity:.35}
.gm .gm-tally i.hit{background:#d32f2f;opacity:1}
.gm .gm-tally i.miss{background:#e9e2cf;opacity:.9}
.gm .gm-tally i.stolen{background:#42a5f5;opacity:1}
.gm .gm-tally i.abducted{background:#76ff03;opacity:1}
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
.gm .gm-toast b{color:#ffb74d}
.gm .gm-card .gm-shop{margin:16px -16px -18px;padding:12px 16px 14px;background:#f2f4f5;border-top:1px solid #dde2e5;border-radius:0 0 18px 18px;font-family:-apple-system,system-ui,sans-serif}
.gm .gm-card .gm-shop span{display:block;font:600 11px -apple-system,system-ui,sans-serif;color:#6b7680;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px}
.gm .gm-card .gm-shop button{width:100%;min-height:44px;border-radius:10px;border:1px solid #c9d1d6;background:#fff;color:#1d2b33;font:600 15px -apple-system,system-ui,sans-serif}
.gm .gm-toast button{margin-left:8px;border:0;border-radius:8px;background:#e65100;color:#fff;font:800 14px system-ui,sans-serif;padding:8px 10px}
`;
document.head.appendChild(css);

const root = document.createElement("div");
root.className = "gm"; root.hidden = true;
root.innerHTML = `<canvas></canvas>
<div class="gm-top"><span class="gm-pill" id="gmScore"><small>Score</small>0</span><span class="gm-pill" id="gmLevel"></span>
<button class="xbtn" id="gmX" aria-label="Close">×</button></div>
<div class="gm-bot"><div class="gm-box gm-shells" id="gmShells"></div><div class="gm-box gm-tally" id="gmTally"></div></div>
<button class="gm-juke" id="gmJuke" hidden>JUKE!<small>3 left</small></button>
<div class="gm-scr" id="gmScr"><div class="gm-card" id="gmCard"></div></div>`;
document.body.appendChild(root);
const cv = root.querySelector("canvas"), ctx = cv.getContext("2d");
const $ = id => root.querySelector("#" + id);
const scr = $("gmScr"), card = $("gmCard"), juke = $("gmJuke");

// ---------- world ----------
// The world is 100 units wide; its height follows the screen. Depth z: 0 = far edge of the field, 1 = right in front.
const W = 100, DT = 1 / 60, TAU = Math.PI * 2;
let H = 200, k = 4, dpr = 1, bg = null, fg = null, theme = "dawn", clouds = [];
const horizon = () => H * 0.40, nearY = () => H * 0.80;
const groundY = z => horizon() + 6 + z * (nearY() - horizon() - 6);
const scaleAt = z => 0.42 + 0.58 * z;
const BUSHES = [{x:10, rx:11, ry:8}, {x:52, rx:9, ry:7}, {x:90, rx:12, ry:8.5}];
const bushY = () => nearY() + 4;
const THEMES = {
  dawn:    {sky:["#24375f", "#e98d5a", "#f7cf8a"], sun:"rgba(255,236,190,.95)", sunY:-6, hills:"#5c6b78", trees:["#2f4a3a", "#1f3a2b"], field:["#9b8f4f", "#8a7f3c", "#5d6b2c"], cloud:"rgba(255,214,190,.55)"},
  morning: {sky:["#3f7fc4", "#8fc1e8", "#d9eef7"], sun:"rgba(255,252,225,.95)", sunY:-30, hills:"#6f8796", trees:["#2f5a40", "#214a32"], field:["#a3a25a", "#8e9445", "#62782f"], cloud:"rgba(255,255,255,.8)"},
  gold:    {sky:["#4a83b8", "#e8c57a", "#f5dfa0"], sun:"rgba(255,240,190,.95)", sunY:-18, hills:"#76826e", trees:["#3d5a2e", "#2a4422"], field:["#c2a65a", "#a88d3f", "#6f7230"], cloud:"rgba(255,246,220,.7)"},
  dusk:    {sky:["#1e1b45", "#8a4a7a", "#f08a5d"], sun:"rgba(255,170,120,.95)", sunY:-3, hills:"#4c4766", trees:["#2a2f3a", "#1b2129"], field:["#7c7448", "#666033", "#424a24"], cloud:"rgba(240,150,150,.45)"},
  snow:    {sky:["#8fa5b8", "#c9d5de", "#e6ecf0"], sun:"rgba(255,255,250,.85)", sunY:-26, hills:"#8a99a6", trees:["#2c4a3a", "#1f3a2b"], field:["#eef3f6", "#e2e9ed", "#cfd9de"], cloud:"rgba(255,255,255,.85)"},
  night:   {sky:["#03061a", "#0b1640", "#1a2a5a"], moon:true, hills:"#1b2338", trees:["#0f1a1c", "#0a1214"], field:["#2f3b2a", "#263222", "#1a2416"], cloud:"rgba(120,140,190,.25)"}
};

function resize(){
  const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight;
  dpr = Math.min(3, devicePixelRatio || 1);   // sharp on high-res phone screens
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  k = w / W; H = h / k;
  drawBackground(); drawForeground();
  if(!clouds.length){ const r = rng(99); for(let i = 0; i < 6; i++) clouds.push({x:r() * 130 - 15, y:8 + r() * 0.22 * 200, w:10 + r() * 16, v:.4 + r() * .8}); }
}
function setTheme(t){ if(theme !== t){ theme = t; if(bg) { drawBackground(); drawForeground(); } } }
function layer(){ const c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height; const g = c.getContext("2d"); g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); return [c, g]; }
function drawBackground(){
  const T = THEMES[theme]; let g; [bg, g] = layer();
  const hz = horizon();
  let gr = g.createLinearGradient(0, 0, 0, hz);
  gr.addColorStop(0, T.sky[0]); gr.addColorStop(.6, T.sky[1]); gr.addColorStop(1, T.sky[2]);
  g.fillStyle = gr; g.fillRect(0, 0, W, hz + 1);
  const r = rng(7);
  if(T.moon){
    for(let i = 0; i < 90; i++){ g.fillStyle = "rgba(255,255,255," + (.3 + r() * .7) + ")"; g.beginPath(); g.arc(r() * W, r() * hz * .85, .12 + r() * .25, 0, TAU); g.fill(); }
    const mg = g.createRadialGradient(74, hz * .3, 1, 74, hz * .3, 14); mg.addColorStop(0, "rgba(220,230,255,.35)"); mg.addColorStop(1, "rgba(220,230,255,0)");
    g.fillStyle = mg; g.beginPath(); g.arc(74, hz * .3, 14, 0, TAU); g.fill();
    g.fillStyle = "#eef1ff"; g.beginPath(); g.arc(74, hz * .3, 4.5, 0, TAU); g.fill();
    g.fillStyle = "rgba(160,170,200,.45)"; [[72.5, hz * .3 - 1, 1], [75.6, hz * .3 + 1.4, .7], [73.4, hz * .3 + 2, .5]].forEach(c => { g.beginPath(); g.arc(c[0], c[1], c[2], 0, TAU); g.fill(); });
  } else {
    const sy = hz + T.sunY, sg = g.createRadialGradient(72, sy, 1, 72, sy, 26);
    sg.addColorStop(0, T.sun); sg.addColorStop(.25, T.sun.replace(/[\d.]+\)$/, ".35)")); sg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = sg; g.fillRect(40, sy - 30, 64, 60);
    g.fillStyle = T.sun; g.beginPath(); g.arc(72, sy, 6.5, 0, TAU); g.fill();
  }
  // far hills, two layers
  [[T.hills, 9, 5, .55], [T.hills, 5, 3, 1]].forEach(([c, a, b, op], i) => {
    g.globalAlpha = op; g.fillStyle = c; g.beginPath(); g.moveTo(0, hz);
    for(let x = 0; x <= W; x += 2) g.lineTo(x, hz - a - b * Math.sin(x / (13 - i * 4) + i) - 2.5 * Math.sin(x / 5.3 + i * 2));
    g.lineTo(W, hz); g.fill(); g.globalAlpha = 1;
  });
  // spruce line with a few birches
  for(let row = 0; row < 3; row++){
    g.fillStyle = T.trees[row ? 1 : 0];
    for(let x = -3; x < W + 4; x += 1.6 + r() * 1.8){
      const h = 6 + r() * 9 + row * 2.5, b = hz + 1 + row * .8, w = 2 + row * .5 + r() * .6;
      g.beginPath(); g.moveTo(x, b - h);
      for(let t = 1; t <= 4; t++){ const yy = b - h + h * t / 4; g.lineTo(x - w * t / 4 - .5, yy - .6); g.lineTo(x - w * t / 4 * .6, yy - .6); }
      g.lineTo(x, b);
      for(let t = 4; t >= 1; t--){ const yy = b - h + h * t / 4; g.lineTo(x + w * t / 4 * .6, yy - .6); g.lineTo(x + w * t / 4 + .5, yy - .6); }
      g.closePath(); g.fill();
    }
  }
  for(const bx of [6, 31, 63, 95]){
    g.strokeStyle = theme === "night" ? "#8a8f99" : "#efece2"; g.lineWidth = .7; g.beginPath(); g.moveTo(bx, hz + 2); g.lineTo(bx + .5, hz - 13); g.stroke();
    g.strokeStyle = "#333"; g.lineWidth = .25; for(let y = hz - 11; y < hz + 1; y += 2.3){ g.beginPath(); g.moveTo(bx - .3, y); g.lineTo(bx + .3, y + .2); g.stroke(); }
    g.fillStyle = theme === "gold" ? "rgba(224,160,40,.9)" : theme === "night" ? "rgba(40,60,40,.8)" : "rgba(110,160,60,.85)";
    for(let i = 0; i < 7; i++){ g.beginPath(); g.arc(bx + (r() - .5) * 5, hz - 13 + (r() - .3) * 5, 1.4 + r(), 0, TAU); g.fill(); }
  }
  // treeline mist
  gr = g.createLinearGradient(0, hz - 4, 0, hz + 6); gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(.6, theme === "night" ? "rgba(120,140,180,.12)" : "rgba(255,255,255,.22)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, hz - 4, W, 10);
  // field
  gr = g.createLinearGradient(0, hz, 0, H);
  gr.addColorStop(0, T.field[0]); gr.addColorStop(.4, T.field[1]); gr.addColorStop(1, T.field[2]);
  g.fillStyle = gr; g.fillRect(0, hz, W, H - hz);
  // mown rows and grass texture
  g.strokeStyle = "rgba(0,0,0,.06)"; g.lineWidth = .6;
  for(let i = 0; i < 12; i++){ const z = i / 12, y = groundY(z); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + .4); g.stroke(); }
  for(let i = 0; i < 700; i++){
    const z = r(), x = r() * W, y = groundY(z) + r() * 3, s = scaleAt(z);
    g.strokeStyle = r() < .5 ? "rgba(50,55,15,.35)" : "rgba(220,210,140,.22)"; g.lineWidth = .18 * s + .05;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - .2 * s, y - 1.2 * s, x - .7 * s, y - 2.2 * s); g.moveTo(x, y); g.quadraticCurveTo(x + .2 * s, y - 1.3 * s, x + .5 * s, y - 2.4 * s); g.stroke();
  }
  // apple tree and a hunting stand at the treeline, for flavour
  g.strokeStyle = "#3b2a1a"; g.lineWidth = .5;
  g.beginPath(); g.moveTo(18, hz + 4); g.lineTo(19.5, hz - 6); g.moveTo(23, hz + 4); g.lineTo(21.5, hz - 6); g.moveTo(18.6, hz); g.lineTo(22.6, hz - 3); g.stroke();
  g.fillStyle = "#4a3520"; g.fillRect(18.4, hz - 8.6, 4.2, 2.8); g.fillStyle = "#2d2013"; g.fillRect(18.9, hz - 8, 3.2, 1.2);
  g.fillStyle = "#4a3520"; g.fillRect(84.6, hz - 1, .9, 6);
  g.fillStyle = theme === "night" ? "#1d2b1a" : "#4f7a34"; g.beginPath(); g.arc(85, hz - 3, 4.4, 0, TAU); g.fill();
  g.fillStyle = "#c62828"; for(let i = 0; i < 9; i++){ g.beginPath(); g.arc(85 + (r() - .5) * 7, hz - 3 + (r() - .5) * 6, .35, 0, TAU); g.fill(); }
}
// bushes and long grass along the bottom, drawn over everything on the field
function drawForeground(){
  let g; [fg, g] = layer();
  const y = bushY(), r = rng(31), night = theme === "night";
  for(const b of BUSHES){
    for(let i = 0; i < 34; i++){
      const a = r() * Math.PI, d = Math.sqrt(r()), lx = b.x + Math.cos(a) * b.rx * d * (r() < .5 ? -1 : 1), ly = y - Math.sin(a) * b.ry * d * 1.1 + b.ry * .25;
      const shade = .55 + (1 - (ly - (y - b.ry)) / (b.ry * 1.4)) * .45;
      g.fillStyle = night ? `rgb(${18 * shade},${40 * shade},${20 * shade})` : `rgb(${44 * shade + 6},${92 * shade + 8},${36 * shade + 4})`;
      g.beginPath(); g.ellipse(lx, ly, 2.4 + r() * 1.6, 1.8 + r() * 1.2, r() * 3, 0, TAU); g.fill();
    }
    if(!night){ g.fillStyle = "rgba(180,40,40,.9)"; for(let i = 0; i < 5; i++){ g.beginPath(); g.arc(b.x + (r() - .5) * b.rx * 1.4, y - r() * b.ry * .8, .4, 0, TAU); g.fill(); } }
  }
  for(let i = 0; i < 160; i++){
    const x = r() * W, by = H - r() * 7, h = 3 + r() * 6;
    g.strokeStyle = night ? "rgba(20,35,20,.9)" : r() < .5 ? "rgba(70,90,30,.9)" : "rgba(120,130,50,.85)"; g.lineWidth = .35 + r() * .3;
    g.beginPath(); g.moveTo(x, by); g.quadraticCurveTo(x + (r() - .5) * 2, by - h * .6, x + (r() - .5) * 4, by - h); g.stroke();
  }
}
function inBush(x, y){
  const by = bushY();
  return BUSHES.some(b => ((x - b.x) / (b.rx * 1.05)) ** 2 + ((y - by) / b.ry) ** 2 < 1);
}

// ---------- drawing the critters (vector art, sharp at any screen resolution) ----------
const shadow = (g, x, y, rx, a) => { g.fillStyle = "rgba(0,0,0," + (a == null ? .22 : a) + ")"; g.beginPath(); g.ellipse(x, y, rx, rx * .18, 0, 0, TAU); g.fill(); };
function drawDeer(g, e){
  const s = scaleAt(e.z) * (e.sz || 1), x = e.x, gy = groundY(e.z), y = gy - e.hop;
  if(e.boss && e.state !== "dead"){ const ag = g.createRadialGradient(x, y - 9 * s, 1, x, y - 9 * s, 16 * s); ag.addColorStop(0, "rgba(230,240,255,.45)"); ag.addColorStop(1, "rgba(230,240,255,0)"); g.fillStyle = ag; g.beginPath(); g.arc(x, y - 9 * s, 16 * s, 0, TAU); g.fill(); }
  if(e.state !== "dead") shadow(g, x, gy + .2, 6.5 * s, Math.max(.05, .24 - e.hop * .01));
  g.save(); g.translate(x, y); g.scale(s * e.dir, s);
  const dead = e.state === "dead";
  if(dead){ const f = Math.min(1, e.fallT * 3); g.translate(0, -f * 1.2); g.rotate(f * Math.PI / 2); }
  const run = ((e.state === "run" || e.state === "bolt") && !e.pausedT && e.hop < 1) || e.state === "carried";
  if(e.state === "carried") e.phase += .4;
  const ph = e.phase, sw = run ? Math.sin(ph) : 0;
  const gold = e.golden, ghost = e.boss, c1 = ghost ? "#e6e9ee" : gold ? "#d9a520" : "#8b5a2b", c2 = ghost ? "#ffffff" : gold ? "#ffe082" : "#b07a46", dark = ghost ? "#9aa1ab" : gold ? "#8d6e1a" : "#5b3a20";
  if(e.kind === "decoy" && e.wobble > 0){ e.wobble--; g.rotate(Math.sin(e.wobble * .6) * .08); }
  g.lineCap = "round"; g.lineJoin = "round";
  const leg = (hx, a, back, far) => {
    const kx = hx + Math.sin(a) * 2.2 + (back ? -.8 : .4), ky = -3.4 + Math.abs(Math.sin(a)) * .3;
    const fx = kx + Math.sin(a * .7) * 2.2 + (back ? .4 : 0), fy = e.hop > 1 ? -1.4 : -.3;
    g.strokeStyle = far ? dark : c1; g.lineWidth = back ? 1.35 : 1.1; g.beginPath(); g.moveTo(hx, -7); g.lineTo(kx, ky); g.stroke();
    g.lineWidth = .7; g.beginPath(); g.moveTo(kx, ky); g.lineTo(fx, fy); g.stroke();
    g.fillStyle = "#222"; g.beginPath(); g.ellipse(fx + .15, fy + .15, .45, .3, 0, 0, TAU); g.fill();
  };
  const hopLeg = e.hop > 1 ? 1.2 : 0;
  leg(-4.4, sw * .65 + hopLeg, true, true); leg(4.3, -sw * .6 - hopLeg, false, true);
  // tail: the white flag goes up when they run
  g.fillStyle = "#fff"; g.beginPath(); g.ellipse(-6.7, run || e.hop > 1 ? -10.6 : -8.8, 1.05, run || e.hop > 1 ? 2.1 : 1.3, run ? -.5 : .2, 0, TAU); g.fill();
  if(!run){ g.fillStyle = c1; g.beginPath(); g.ellipse(-6.5, -9.3, .6, 1, .2, 0, TAU); g.fill(); }
  // body with shading
  const bgr = g.createLinearGradient(0, -11.6, 0, -5); bgr.addColorStop(0, dark); bgr.addColorStop(.35, c1); bgr.addColorStop(.85, c2); bgr.addColorStop(1, "#efe3cf");
  g.fillStyle = bgr; g.beginPath();
  g.moveTo(-6.6, -9.6); g.bezierCurveTo(-6.2, -12, -1, -11.8, 3, -11.2); g.bezierCurveTo(5.4, -10.8, 6.6, -9.6, 6.3, -7.6);
  g.bezierCurveTo(6, -5.6, 3, -5.3, 0, -5.4); g.bezierCurveTo(-4, -5.4, -6.9, -6.2, -6.6, -9.6); g.fill();
  g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.ellipse(-5.6, -8.4, 1.2, 1.7, 0, 0, TAU); g.fill();   // rump patch
  leg(-3.2, -sw * .65 - hopLeg, true, false); leg(5.1, sw * .6 + hopLeg, false, false);
  // neck and head
  g.fillStyle = c1; g.beginPath(); g.moveTo(3.4, -10.6); g.quadraticCurveTo(5.6, -14, 7.2, -15.4); g.lineTo(9.4, -14.2); g.quadraticCurveTo(7.6, -11, 6.4, -7.6); g.fill();
  g.fillStyle = "#fff"; g.beginPath(); g.ellipse(7.9, -12.9, .8, 1.5, .55, 0, TAU); g.fill();   // throat patch
  const hgr = g.createLinearGradient(7, -16.5, 12, -13); hgr.addColorStop(0, c1); hgr.addColorStop(1, dark);
  g.fillStyle = hgr; g.beginPath(); g.moveTo(7, -15.9); g.quadraticCurveTo(8.6, -17, 10.2, -15.6); g.quadraticCurveTo(11.6, -14.9, 12.3, -14.2);
  g.quadraticCurveTo(12.2, -13.3, 11.2, -13.3); g.quadraticCurveTo(9, -13.1, 7.6, -13.9); g.closePath(); g.fill();
  g.fillStyle = "#1a1a1a"; g.beginPath(); g.ellipse(12.1, -14, .5, .42, 0, 0, TAU); g.fill();
  g.fillStyle = "#f3efe6"; g.beginPath(); g.ellipse(11, -13.45, .7, .25, 0, 0, TAU); g.fill();   // white muzzle band
  // ears
  g.fillStyle = c1; g.beginPath(); g.ellipse(7.3, -17.2, .75, 1.85, -.55, 0, TAU); g.fill();
  g.fillStyle = "#e7c9b0"; g.beginPath(); g.ellipse(7.4, -17.1, .35, 1.2, -.55, 0, TAU); g.fill();
  if(ghost){   // the Ghost Buck's rack: big, pale, with extra tines
    for(const [dx, col, w] of [[-.9, "#b9bec6", .7], [0, "#f5f7fa", .9]]){
      g.strokeStyle = col; g.lineWidth = w; g.beginPath();
      g.moveTo(8.1 + dx, -16.4); g.bezierCurveTo(6.4 + dx, -21, 9 + dx, -25, 14 + dx, -24.6);
      for(const [a, b, c, d] of [[7.6, -18.6, 6.2, -21], [8, -20.8, 7.6, -24], [9.6, -22.8, 9.8, -26.4], [11.6, -23.8, 12.6, -27.2], [13.2, -24.3, 15.2, -26]]){ g.moveTo(a + dx, b); g.lineTo(c + dx, d); }
      g.stroke();
    }
  } else if(e.buck || gold){
    const beam = (dx, col, w) => {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath();
      g.moveTo(8.1 + dx, -16.4); g.bezierCurveTo(7.2 + dx, -19.4, 9 + dx, -21.6, 12 + dx, -21.4);
      g.moveTo(8.3 + dx, -18.4); g.lineTo(7.3 + dx, -20.4); g.moveTo(9 + dx, -20.2); g.lineTo(9.3 + dx, -22.4);
      g.moveTo(10.3 + dx, -21.1); g.lineTo(11.1 + dx, -23); g.stroke();
    };
    beam(-.7, gold ? "#b8860b" : "#bfb08a", .55); beam(0, gold ? "#fff3b0" : "#efe4c4", .7);
  }
  if(dead){
    g.strokeStyle = "#111"; g.lineWidth = .35;
    g.beginPath(); g.moveTo(8.6, -15.8); g.lineTo(9.7, -14.7); g.moveTo(9.7, -15.8); g.lineTo(8.6, -14.7); g.stroke();
    g.fillStyle = "#e57373"; g.beginPath(); g.ellipse(11.5, -13, .5, .9, .3, 0, TAU); g.fill();   // tongue out
  } else {
    g.fillStyle = "#f1e4d0"; g.beginPath(); g.ellipse(9.2, -15.25, .75, .6, 0, 0, TAU); g.fill();
    g.fillStyle = "#111"; g.beginPath(); g.arc(9.3, -15.25, .42, 0, TAU); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(9.45, -15.4, .13, 0, TAU); g.fill();
  }
  if(e.jukeT > 0){ g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = .4; for(let i = 0; i < 3; i++){ g.beginPath(); g.moveTo(-8 - i * 1.6, -9 + i * 1.5); g.lineTo(-11 - i * 1.6, -9 + i * 1.5); g.stroke(); } }
  g.restore();
  if(gold && !dead && (e.life % 20) < 10){ g.fillStyle = "rgba(255,250,200,.95)"; for(let i = 0; i < 3; i++){ const a = e.life * .1 + i * 2.1; g.beginPath(); g.arc(x + Math.cos(a) * 7 * s, y - 10 * s + Math.sin(a) * 5 * s, .5, 0, TAU); g.fill(); } }
}
function person(g, o){   // a person standing at the origin, ~22 units tall, facing right
  const sw = o.sw || 0;
  g.lineCap = "round"; g.lineJoin = "round";
  g.strokeStyle = o.pants; g.lineWidth = 1.9;
  g.beginPath(); g.moveTo(0, -9); g.lineTo(Math.sin(sw) * 2.6, -4.2); g.lineTo(Math.sin(sw) * 3.2, -.8); g.moveTo(0, -9); g.lineTo(-Math.sin(sw) * 2.6, -4.2); g.lineTo(-Math.sin(sw) * 3.2, -.8); g.stroke();
  g.fillStyle = "#3e2723"; [Math.sin(sw) * 3.2, -Math.sin(sw) * 3.2].forEach(fx => { g.beginPath(); g.ellipse(fx + .5, -.5, 1.3, .6, 0, 0, TAU); g.fill(); });
  g.fillStyle = o.coat; g.beginPath(); g.moveTo(-2.8, -16.4); g.quadraticCurveTo(0, -17.6, 2.9, -16.4); g.lineTo(3.1, -8.6); g.lineTo(-3.1, -8.6); g.closePath(); g.fill();
  if(o.camo){ g.fillStyle = "#3e4a2a"; [[-1.6, -14, 1], [1.2, -12, .9], [-.4, -10, .8], [1.8, -15, .6]].forEach(c => { g.beginPath(); g.arc(c[0], c[1], c[2], 0, TAU); g.fill(); }); }
  if(o.vest){ g.fillStyle = o.vest; g.fillRect(-3, -16.2, 6.1, 6.6); g.fillStyle = "rgba(255,255,255,.75)"; g.fillRect(-3, -12.6, 6.1, .5); g.fillStyle = "#333"; g.fillRect(-.25, -16.2, .5, 6.6); }
  g.strokeStyle = o.sleeve || o.coat; g.lineWidth = 1.5; g.beginPath(); g.moveTo(2, -15.4); g.lineTo(3.6 + Math.sin(-sw) * .6, -12); g.lineTo(o.armUp ? 6.5 : 4.4, o.armUp ? -14 : -9.6); g.stroke();
  g.fillStyle = "#e0ac7e"; g.beginPath(); g.arc(.5, -18.8, 2.1, 0, TAU); g.fill();
  if(o.beard){ g.fillStyle = o.beard; g.beginPath(); g.ellipse(1.1, -17.4, 1.6, 1.1, 0, 0, Math.PI); g.fill(); }
  g.fillStyle = "#111"; g.beginPath(); g.arc(1.6, -19.2, .25, 0, TAU); g.fill();
  if(!o.hatOff){ g.fillStyle = o.hat; g.beginPath(); g.ellipse(.4, -20.4, 2.3, 1.4, 0, Math.PI, TAU); g.fill(); g.fillRect(.4, -20.6, 3.6, .6); }
}
function drawGary(g, e){
  const s = scaleAt(e.z), x = e.x, y = groundY(e.z);
  shadow(g, x, y + .2, (e.atv ? 7 : 3.4) * s);
  g.save(); g.translate(x, y); g.scale(s * e.dir, s);
  const sw = e.state === "stomp" ? Math.sin(e.phase) * .9 : e.atv ? 0 : Math.sin(e.phase) * .55;
  if(e.atv){
    g.translate(0, Math.sin(e.life * .5) * .15);
    g.fillStyle = "#222"; [-4.4, 4.4].forEach(wx => { g.beginPath(); g.arc(wx, -2, 2.1, 0, TAU); g.fill(); g.fillStyle = "#777"; g.beginPath(); g.arc(wx, -2, .8, 0, TAU); g.fill(); g.fillStyle = "#222"; });
    g.fillStyle = "#b71c1c"; g.beginPath(); g.moveTo(-6.5, -4); g.lineTo(-5, -6.6); g.lineTo(5.6, -6.6); g.lineTo(7, -4); g.closePath(); g.fill();
    g.strokeStyle = "#555"; g.lineWidth = .4; g.strokeRect(-6, -7.6, 3, 1); g.strokeRect(4, -7.6, 3, 1);
    g.translate(-.6, -5.2); g.scale(.85, .85);
    person(g, {pants:"#2b3a55", coat:"#6d4c41", vest:"#ff6d00", hat:"#ff6d00", beard:"#9e9e9e", armUp:true, hatOff:e.hatOff});
  } else person(g, {sw, pants:"#2b3a55", coat:"#8d3b2a", sleeve:"#a33a2a", vest:"#ff6d00", hat:"#ff6d00", beard:"#9e9e9e", hatOff:e.hatOff});
  if(e.thermos && !e.atv){ g.fillStyle = "#2e7d32"; g.fillRect(4, -11, 1.3, 3); g.fillStyle = "#ccc"; g.fillRect(4, -11.5, 1.3, .6); }
  if(e.hatOff){ g.fillStyle = "#ff6d00"; g.save(); g.translate(1, -24 - e.fallT * 6); g.rotate(e.fallT * 6); g.fillRect(-2.4, -.9, 4.8, 1.8); g.restore(); }
  g.restore();
}
function drawTruck(g, e){
  const s = scaleAt(e.z), x = e.x, y = groundY(e.z);
  shadow(g, x, y + .2, 13 * s);
  g.save(); g.translate(x, y); g.scale(s * e.dir, s);
  const bounce = e.state === "stop" ? 0 : Math.sin(e.life * .6) * .25;
  g.translate(0, bounce);
  g.fillStyle = "#1b1b1b"; [-7.5, 7].forEach(wx => { g.beginPath(); g.arc(wx, -2.4, 2.4, 0, TAU); g.fill(); g.fillStyle = "#9e9e9e"; g.beginPath(); g.arc(wx, -2.4, 1, 0, TAU); g.fill(); g.fillStyle = "#1b1b1b"; });
  const body = "#8e2a1f";
  g.fillStyle = body; g.beginPath(); g.moveTo(-12.5, -3.6); g.lineTo(-12.5, -7.6); g.lineTo(1, -7.6); g.lineTo(2.2, -12.4); g.lineTo(8.4, -12.4); g.lineTo(11.4, -7.8); g.lineTo(12.6, -7.4); g.lineTo(12.6, -3.6); g.closePath(); g.fill();
  g.fillStyle = "rgba(120,60,20,.55)"; [[-9, -5.6, 1.6], [4, -4.6, 1.1], [-3, -6.6, .9]].forEach(c => { g.beginPath(); g.arc(c[0], c[1], c[2], 0, TAU); g.fill(); });   // rust
  if(e.dented){ g.strokeStyle = "#3a120c"; g.lineWidth = .35; g.beginPath(); g.moveTo(-11, -6.8); g.lineTo(-9.6, -5.4); g.lineTo(-10.6, -4.4); g.stroke(); }
  g.fillStyle = "#b3d4e8"; g.beginPath(); g.moveTo(2.9, -11.6); g.lineTo(7.8, -11.6); g.lineTo(9.9, -8.2); g.lineTo(2.2, -8.2); g.closePath(); g.fill();
  g.fillStyle = "#e0ac7e"; g.beginPath(); g.arc(6.2, -9.9, 1.2, 0, TAU); g.fill();   // driver
  g.fillStyle = "#ff6d00"; g.fillRect(5, -11.3, 2.4, .7);
  g.fillStyle = "#e0e0e0"; g.fillRect(-12.7, -8.2, 13.6, .6); g.fillStyle = "#ffeb3b"; g.fillRect(11.6, -7.2, 1, 1);
  if(e.state === "stop" || e.flashT > 0){ g.strokeStyle = "#2b2b2b"; g.lineWidth = .6; g.beginPath(); g.moveTo(8, -9.6); g.lineTo(15.5, -10.8); g.stroke();
    if(e.flashT > 0){ g.fillStyle = "rgba(255,220,120,.95)"; g.beginPath(); g.moveTo(15.5, -10.8); g.lineTo(18.6, -12.2); g.lineTo(17.8, -10.6); g.lineTo(18.9, -9.2); g.closePath(); g.fill(); } }
  g.restore();
}
function drawWreck(g, e){
  const s = scaleAt(e.z), x = e.x, y = groundY(e.z);
  g.save(); g.translate(x, y - 1.2 * s); g.scale(s * .8, s * .8); g.rotate(-.35);
  const sg = g.createLinearGradient(0, -2, 0, 2); sg.addColorStop(0, "#cfd8dc"); sg.addColorStop(1, "#455a64");
  g.fillStyle = sg; g.beginPath(); g.ellipse(0, 0, 9, 2.4, 0, 0, TAU); g.fill();
  g.fillStyle = "rgba(160,200,220,.7)"; g.beginPath(); g.ellipse(0, -1.6, 3, 2.6, 0, Math.PI, TAU); g.fill();
  g.strokeStyle = "#263238"; g.lineWidth = .4; g.beginPath(); g.moveTo(-2, -3.6); g.lineTo(-.6, -2); g.lineTo(-1.6, -1.4); g.stroke();
  g.restore();
}
function drawMib(g, e){
  const s = scaleAt(e.z), x = e.x, y = groundY(e.z);
  shadow(g, x, y + .2, 13 * s);
  g.save(); g.translate(x, y); g.scale(s * e.dir, s);
  g.fillStyle = "#111"; [-7.5, 7].forEach(wx => { g.beginPath(); g.arc(wx, -2.4, 2.4, 0, TAU); g.fill(); });
  g.fillStyle = "#16181b"; g.beginPath(); g.moveTo(-12.5, -3.4); g.lineTo(-12.5, -12); g.lineTo(6, -12); g.lineTo(10, -8); g.lineTo(12.6, -7.4); g.lineTo(12.6, -3.4); g.closePath(); g.fill();
  g.fillStyle = "#2c3e50"; g.fillRect(-11, -11, 5.4, 3.2); g.fillRect(-4.6, -11, 5.4, 3.2); g.beginPath(); g.moveTo(1.8, -11); g.lineTo(5.6, -11); g.lineTo(8.6, -7.8); g.lineTo(1.8, -7.8); g.closePath(); g.fill();
  g.fillStyle = "#e0e0e0"; g.fillRect(11.6, -7, 1, .9);
  g.restore();
  if(e.state === "park"){   // two agents by the wreck, carrying it to the SUV near the end
    for(const k of [0, 1]){
      const ax = e.target - e.dir * (2 + k * 4) - (e.t > 60 ? (e.t - 60) / 50 * e.dir * 6 : 0);
      g.save(); g.translate(Math.max(1, Math.min(W - 1, ax)), y); g.scale(s * -e.dir, s);
      person(g, {pants:"#111", coat:"#16181b", sleeve:"#16181b", hat:"#16181b", armUp: e.t > 60});
      g.fillStyle = "#000"; g.fillRect(.2, -19.6, 2.4, .7);   // sunglasses
      g.fillStyle = "#fff"; g.beginPath(); g.moveTo(-.4, -16.4); g.lineTo(.6, -14.6); g.lineTo(1.4, -16.4); g.closePath(); g.fill();
      g.restore();
    }
  }
}
function drawDnr(g, e){
  const s = scaleAt(e.z), x = e.x, y = groundY(e.z);
  shadow(g, x, y + .2, 3.4 * s);
  g.save(); g.translate(x, y); g.scale(s * e.dir, s);
  person(g, {sw: e.state === "walk" ? Math.sin(e.phase) * .55 : 0, pants:"#3e4a2a", coat:"#6b7a4a", sleeve:"#5e6c40", hat:"#4e5a32"});
  g.fillStyle = "#ffd54f"; g.beginPath(); g.arc(1.6, -14.6, .6, 0, TAU); g.fill();   // badge
  g.fillStyle = "#4e5a32"; g.fillRect(-2.6, -20.9, 5.6, .6);   // wide brim
  g.fillStyle = "#fff"; g.fillRect(-2.9, -13.2, 1.4, .8); g.fillStyle = "#2e7d32"; g.fillRect(-2.9, -12.4, 1.4, .3);
  g.restore();
}
function darrenPos(e){ const r = e.rise, base = bushY() + 4 + (1 - r) * 18; return {x:e.x, y:base}; }
function drawDarren(g, e){
  const p = darrenPos(e);
  g.save(); g.translate(p.x, p.y); g.scale(1.05 * e.dir, 1.05);
  person(g, {pants:"#4b5320", coat:"#5d6b3a", camo:true, hat:"#ff6d00", beard:"#5d4037", armUp:true, hatOff:e.hatOff});
  g.strokeStyle = "#2b2b2b"; g.lineWidth = .7; g.beginPath(); g.moveTo(2.5, -14); g.lineTo(10, -15.5 + (e.aimT || 0) * 0); g.stroke();
  g.fillStyle = "#5d4037"; g.fillRect(1.4, -14.6, 2.6, 1.3);
  if(e.flashT > 0){ g.fillStyle = "rgba(255,220,120,.95)"; g.beginPath(); g.moveTo(10, -15.5); g.lineTo(13.5, -17); g.lineTo(12.6, -15.4); g.lineTo(13.8, -13.8); g.closePath(); g.fill(); }
  g.restore();
}
function drawCritter(g, e){
  const s = scaleAt(e.z), x = e.x, y = groundY(e.z), sp = e.sub, ph = e.phase;
  if(sp !== "eagle") shadow(g, x, y + .2, (sp === "moose" ? 9 : sp === "cow" ? 8 : 3.6) * s);
  g.save(); g.translate(x, sp === "eagle" ? e.y : y); g.scale(s * e.dir, s); g.lineCap = "round"; g.lineJoin = "round";
  const sw = Math.sin(ph) * .6;
  const legs = (xs, top, len, col, w) => { g.strokeStyle = col; g.lineWidth = w; xs.forEach((lx, i) => { const a = (i % 2 ? sw : -sw); g.beginPath(); g.moveTo(lx, top); g.lineTo(lx + Math.sin(a) * len * .4, top + len); g.stroke(); }); };
  if(sp === "moose"){
    g.scale(1.25, 1.25);
    legs([-5, -3.4, 4, 5.6], -8, 8, "#2b1d14", 1.4);
    g.fillStyle = "#3e2a1c"; g.beginPath(); g.moveTo(-7, -9); g.bezierCurveTo(-7, -15, 2, -16.5, 5, -15); g.bezierCurveTo(7.5, -13.5, 7.5, -9.5, 6, -8); g.bezierCurveTo(2, -7, -5, -7, -7, -9); g.fill();
    g.beginPath(); g.moveTo(4.5, -14); g.quadraticCurveTo(8, -17, 10.5, -14.5); g.lineTo(13.2, -11.6); g.quadraticCurveTo(12.6, -10.4, 11, -10.8); g.lineTo(8, -11); g.closePath(); g.fill();
    g.fillStyle = "#2b1d14"; g.beginPath(); g.ellipse(9.4, -9.4, .8, 1.6, 0, 0, TAU); g.fill();   // the bell
    g.fillStyle = "#c9b48a"; g.beginPath(); g.moveTo(8.5, -15.6); g.quadraticCurveTo(6, -20, 3.5, -19); g.lineTo(4.3, -20.4); g.lineTo(5.6, -19.6); g.lineTo(6.2, -21.2); g.lineTo(7.4, -19.8); g.lineTo(8.6, -21.4); g.lineTo(9.2, -17); g.closePath(); g.fill();
    g.fillStyle = "#111"; g.beginPath(); g.arc(10.6, -13.8, .35, 0, TAU); g.fill();
  } else if(sp === "cow"){
    legs([-5, -3.6, 3.6, 5], -6, 6, "#ddd", 1.2);
    g.fillStyle = "#f5f5f5"; g.beginPath(); g.roundRect ? g.roundRect(-7, -12, 13.5, 6.6, 2.4) : g.rect(-7, -12, 13.5, 6.6); g.fill();
    g.fillStyle = "#222"; [[-4, -10, 2.2, 1.6], [1.5, -8, 1.8, 1.3], [4, -11, 1.4, 1]].forEach(c => { g.beginPath(); g.ellipse(c[0], c[1], c[2], c[3], .4, 0, TAU); g.fill(); });
    g.fillStyle = "#f8bbd0"; g.beginPath(); g.ellipse(1, -5.2, 1.4, .8, 0, 0, TAU); g.fill();
    g.fillStyle = "#f5f5f5"; g.beginPath(); g.ellipse(8, -11.5, 2.2, 1.9, .3, 0, TAU); g.fill();
    g.fillStyle = "#f8bbd0"; g.beginPath(); g.ellipse(9.6, -10.6, 1.1, .9, 0, 0, TAU); g.fill();
    g.strokeStyle = "#e0d6b0"; g.lineWidth = .4; g.beginPath(); g.moveTo(7.2, -13.2); g.lineTo(6.6, -14.4); g.moveTo(8.4, -13.3); g.lineTo(8.8, -14.5); g.stroke();
    g.fillStyle = "#111"; g.beginPath(); g.arc(8.4, -12, .3, 0, TAU); g.fill();
    g.strokeStyle = "#222"; g.lineWidth = .4; g.beginPath(); g.moveTo(-7, -11); g.quadraticCurveTo(-8.5, -8, -7.8, -6); g.stroke();
  } else if(sp === "skunk"){
    g.scale(.9, .9);
    legs([-1.6, 1.6], -1.8, 1.8, "#111", .6);
    g.fillStyle = "#151515"; g.beginPath(); g.ellipse(0, -2.8, 3.2, 1.9, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(-4, -5.6 + Math.sin(ph * .5) * .3, 2.2, 3.6, -.5, 0, TAU); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.ellipse(-.6, -4.2, 3, .45, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-4.2, -6.4, .5, 2.6, -.5, 0, TAU); g.fill();
    g.fillStyle = "#151515"; g.beginPath(); g.ellipse(3.4, -2.8, 1.4, 1.1, 0, 0, TAU); g.fill();
    g.fillStyle = "#fff"; g.fillRect(3.2, -3.9, .3, 1); g.fillStyle = "#f48fb1"; g.beginPath(); g.arc(4.7, -2.6, .3, 0, TAU); g.fill();
  } else if(sp === "porcupine"){
    legs([-1.5, 1.5], -1.4, 1.4, "#3e2723", .6);
    g.fillStyle = "#4e342e"; g.beginPath(); g.ellipse(0, -2.6, 3.6, 2.4, 0, Math.PI, TAU); g.lineTo(3.6, -1.6); g.lineTo(-3.6, -1.6); g.fill();
    g.strokeStyle = "#d7ccc8"; g.lineWidth = .18;
    for(let i = 0; i < 22; i++){ const a = Math.PI + (i / 21) * Math.PI, r = 2.5; g.beginPath(); g.moveTo(Math.cos(a) * r, -2.6 + Math.sin(a) * r * .9); g.lineTo(Math.cos(a) * (r + 1.6), -2.6 + Math.sin(a) * (r + 1.6) * .9); g.stroke(); }
    g.fillStyle = "#6d4c41"; g.beginPath(); g.ellipse(3.6, -2, 1.1, .9, 0, 0, TAU); g.fill();
    g.fillStyle = "#111"; g.beginPath(); g.arc(4.1, -2.3, .2, 0, TAU); g.fill();
  } else if(sp === "eagle"){
    const f = Math.sin(e.life * .3);
    g.scale(1 / s * .9, 1 / s * .9);
    g.fillStyle = "#4e342e"; g.beginPath(); g.moveTo(-2, 0); g.quadraticCurveTo(-6, -4 * f - 2, -10, -5 * f); g.quadraticCurveTo(-6, 0, -2, 1); g.fill();
    g.beginPath(); g.moveTo(2, 0); g.quadraticCurveTo(-1, -4 * f - 2, -4, -6 * f); g.quadraticCurveTo(0, 0, 2, 1); g.fill();
    g.fillStyle = "#3e2723"; g.beginPath(); g.ellipse(0, 0, 4, 1.4, 0, 0, TAU); g.fill();
    g.fillStyle = "#fafafa"; g.beginPath(); g.ellipse(-4.6, .3, 1.4, .8, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(4.2, -.4, 1.3, 0, TAU); g.fill();
    g.fillStyle = "#ffb300"; g.beginPath(); g.moveTo(5.3, -.6); g.lineTo(6.6, 0); g.lineTo(5.3, .3); g.fill();
    g.fillStyle = "#111"; g.beginPath(); g.arc(4.6, -.8, .2, 0, TAU); g.fill();
  } else if(sp === "squatch"){
    g.scale(1.1, 1.1);
    g.strokeStyle = "#3b2a20"; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(0, -10); g.lineTo(Math.sin(sw) * 3.4, -.6); g.moveTo(0, -10); g.lineTo(-Math.sin(sw) * 3.4, -.6); g.stroke();
    g.fillStyle = "#4a3426"; g.beginPath(); g.ellipse(0, -15, 3.8, 6, 0, 0, TAU); g.fill();
    g.strokeStyle = "#4a3426"; g.lineWidth = 1.8; g.beginPath(); g.moveTo(2.4, -18); g.lineTo(4.6 - sw * 2, -9.6); g.moveTo(-2.2, -18); g.lineTo(-4.2 + sw * 2, -10); g.stroke();
    g.fillStyle = "#4a3426"; g.beginPath(); g.arc(.6, -22.4, 2.6, 0, TAU); g.fill();
    g.fillStyle = "#2a1d16"; g.beginPath(); g.ellipse(1.6, -22, 1.4, 1.2, 0, 0, TAU); g.fill();
    g.fillStyle = "#ffeb3b"; g.beginPath(); g.arc(2.3, -22.4, .25, 0, TAU); g.fill();
  }
  if(e.state === "flee" && e.puff > 0){ g.fillStyle = "rgba(255,255,255," + e.puff / 40 + ")"; for(let i = 0; i < 5; i++){ g.beginPath(); g.arc(Math.cos(i * 1.3) * 5, -8 + Math.sin(i * 1.3) * 4, 1.2, 0, TAU); g.fill(); } }
  g.restore();
}
function drawUfo(g, e){
  if(e.beamOn && e.target){
    const t = e.target, ty = groundY(t.z) + .5;
    const bgr = g.createLinearGradient(0, e.y, 0, ty); bgr.addColorStop(0, "rgba(180,255,120,.55)"); bgr.addColorStop(1, "rgba(180,255,120,.12)");
    g.fillStyle = bgr; g.beginPath(); g.moveTo(e.x - 3, e.y + 1); g.lineTo(e.x + 3, e.y + 1); g.lineTo(e.x + 9, ty); g.lineTo(e.x - 9, ty); g.closePath(); g.fill();
    g.strokeStyle = "rgba(220,255,180,.5)"; g.lineWidth = .3;
    for(let i = 0; i < 4; i++){ const yy = e.y + ((e.life * .6 + i * 9) % (ty - e.y)); const w = 3 + (yy - e.y) / (ty - e.y) * 6; g.beginPath(); g.ellipse(e.x, yy, w, w * .18, 0, 0, TAU); g.stroke(); }
  }
  g.save(); g.translate(e.x, e.y); if(e.state === "down") g.rotate(e.fallT * 4);
  const dg = g.createLinearGradient(0, -5, 0, 0); dg.addColorStop(0, "rgba(200,240,255,.9)"); dg.addColorStop(1, "rgba(120,180,220,.7)");
  g.fillStyle = "#7cb342"; g.beginPath(); g.arc(0, -2.6, 1.1, 0, TAU); g.fill();   // the little pilot
  g.fillStyle = "#111"; g.beginPath(); g.ellipse(-.4, -2.8, .3, .45, -.4, 0, TAU); g.ellipse(.4, -2.8, .3, .45, .4, 0, TAU); g.fill();
  g.fillStyle = dg; g.beginPath(); g.ellipse(0, -1.6, 3, 2.8, 0, Math.PI, TAU); g.fill();
  const sg = g.createLinearGradient(0, -2, 0, 2); sg.addColorStop(0, "#eceff1"); sg.addColorStop(.5, "#90a4ae"); sg.addColorStop(1, "#455a64");
  g.fillStyle = sg; g.beginPath(); g.ellipse(0, 0, 9, 2.4, 0, 0, TAU); g.fill();
  for(let i = 0; i < 6; i++){ const on = ((e.life >> 3) + i) % 3 === 0; g.fillStyle = on ? "#ffeb3b" : "#ff7043"; g.beginPath(); g.arc(-6.5 + i * 2.6, .5, .45, 0, TAU); g.fill(); }
  g.restore();
}
function bubble(g, x, y, text){
  g.save(); g.font = "700 3.3px system-ui,sans-serif";
  const rows = []; let cur = "";
  for(const word of text.split(" ")){ const t = cur ? cur + " " + word : word; if(cur && g.measureText(t).width > 58){ rows.push(cur); cur = word; } else cur = t; }
  rows.push(cur);
  const w = Math.min(64, Math.max(...rows.map(r => g.measureText(r).width)) + 4), h = 2 + rows.length * 4.1;
  let bx = Math.max(1, Math.min(W - w - 1, x - w / 2)), by = Math.max(14, y - h - 3);
  g.fillStyle = "rgba(255,255,255,.96)"; g.strokeStyle = "#1f2a1c"; g.lineWidth = .3;
  g.beginPath(); g.roundRect ? g.roundRect(bx, by, w, h, 2) : g.rect(bx, by, w, h); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(Math.max(bx + 2, Math.min(bx + w - 2, x)) - 1.2, by + h); g.lineTo(x, by + h + 2.4); g.lineTo(Math.max(bx + 2, Math.min(bx + w - 2, x)) + 1.2, by + h); g.fill();
  g.fillStyle = "#1f2a1c"; g.textAlign = "center"; g.textBaseline = "middle";
  rows.forEach((r, i) => g.fillText(r, bx + w / 2, by + 3.1 + i * 4.1, w - 2));
  g.restore();
}

// ---------- the simulation (fixed 60 Hz steps so a party round replays the same on every phone) ----------
// cfg: {mode:"solo"|"party", seed, level, deer:[{id,n,style,line}]}
function Sim(cfg){
  const R = rng(cfg.seed), S = this;
  S.cfg = cfg; S.tick = 0; S.ents = []; S.parts = []; S.pools = []; S.floats = []; S.shots = []; S.jukes = []; S.hits = [];
  S.wave = -1; S.shells = 0; S.gap = 60; S.done = false; S.score = 0; S.flash = 0; S.stink = 0; S.fog = 0;
  S.tally = [];   // solo: one entry per deer: null / "hit" / "miss" / "stolen" / "abducted"
  S.pts = {}; S.dodges = {}; S.waveKills = 0; S.hpts = 0; S.strikes = cfg.strikes || 0; S.busted = false;
  const lv = cfg.level || 1;
  const LC = cfg.mode === "solo" ? levelConf(lv) : {mods:new Set(), boss:false, maxStrikes:3};
  const M = k => LC.mods.has(k);
  S.conf = LC; S.maxStrikes = LC.maxStrikes;
  // the other hunters, critters and weirdness turn up more often the higher you go
  const chance = (from, p) => lv >= 8 ? Math.min(.92, p * .8 + .15 + (lv - 8) * .003) : lv >= from ? p : 0;
  if(cfg.mode === "solo"){
    S.quota = Math.min(9, 5 + Math.ceil(lv / 2));
    S.waves = []; let n = 0;
    const last = LC.boss ? 9 : 10;
    while(n < last){ const c = Math.min(last - n, lv >= 25 && R() < .2 ? 4 : lv >= 6 && R() < .3 ? 3 : lv >= 3 && R() < .45 ? 2 : 1); const w = []; for(let i = 0; i < c; i++) w.push(n++); S.waves.push(w); }
    if(LC.boss) S.waves.push([9]);   // the Ghost Buck gets the last wave to himself
    S.tally = Array(10).fill(null);
    // fast ramp for the first dozen levels, then keeps creeping up all the way to 150
    S.speed = Math.min(58, 11 + 2.9 * Math.min(lv - 1, 12) + .15 * Math.max(0, lv - 13)) * (M("rut") ? 1.12 : 1);
    S.wind = M("wind") ? (R() < .5 ? -1 : 1) * (4 + R() * Math.min(10, 3 + lv / 15)) : 0;
  } else {
    S.waves = [0, 1, 2]; S.alive = new Set(cfg.deer.map(d => d.id));
    cfg.deer.forEach(d => { S.pts[d.id] = 0; S.dodges[d.id] = 0; });
  }
  const make = (id, n, style, line, i) => {
    const fromLeft = R() < .5, z = .08 + R() * .84;
    return {id, n, kind:"deer", style, line, buck: R() < .4, x: fromLeft ? -12 : W + 12, z, tz: z, dir: fromLeft ? 1 : -1,
      delay: Math.round(i * (25 + R() * 45)), phase: R() * 6, hop: 0, hopV: 0, state:"wait", fallT:0, jukeT:0, pausedT:0, nextTurn: 40 + R() * 60,
      speed: 0, talkT: 0, talk: "", jukesLeft: 3, life: 0};
  };
  const side = () => R() < .5 ? [-12, 1] : [W + 12, -1];
  S.startWave = () => {
    S.wave++; S.ents = []; S.pools = []; S.waveKills = 0; S.waveT = 0; S.fog = 0;
    if(S.wave >= S.waves.length){ S.done = true; return; }
    if(cfg.mode === "solo"){
      const idx = S.waves[S.wave];
      const bossWave = LC.boss && idx[0] === 9;
      idx.forEach((n, i) => {
        const st = ["zig", "sprint", "sneak"][Math.floor(R() * 3)]; const e = make("d" + n, "", st, null, i); e.slot = n;
        e.speed = S.speed * (st === "sprint" ? 1.25 : st === "sneak" ? .8 : 1) * (.9 + R() * .2);
        if(bossWave){ e.boss = true; e.buck = true; e.sz = 1.35; e.hp = lv === MAX_LEVEL ? 5 : 3; e.style = "zig"; e.speed = S.speed * 1.05; e.line = pick(LINES.boss); }
        else {
          if(R() < chance(7, .12)){ e.golden = true; e.speed *= 1.25; }
          if(M("bucks")) e.buck = true;
          if(M("spike") && R() < .45){ e.spike = true; e.sz = .7; e.speed *= 1.15; }
          if(R() < .35) e.line = pick(LINES.enter);
        }
        S.ents.push(e);
      });
      // does to leave alone on buck-only levels (they don't count toward your 10)
      if(M("bucks") && !bossWave) for(let i = 0; i < 1 + (R() < .4 ? 1 : 0); i++){
        const e = make("doe" + S.wave + "_" + i, "", ["zig", "sneak"][Math.floor(R() * 2)], null, i + 1); e.doe = true; e.buck = false; e.speed = S.speed * (.85 + R() * .2); S.ents.push(e);
      }
      // plastic decoys standing in the field
      if(M("decoy") && !bossWave) for(let i = 0; i < 1 + Math.floor(R() * 2); i++){
        const z = .15 + R() * .75; S.ents.push({id:"decoy" + S.wave + "_" + i, kind:"decoy", x:12 + R() * 76, z, dir: R() < .5 ? 1 : -1, buck: R() < .6, state:"decoy", phase:0, hop:0, life:0, talkT:0, talk:"", fallT:0});
      }
      S.shells = bossWave ? (lv === MAX_LEVEL ? 9 : 6) : M("lean") ? Math.max(2, idx.length) : Math.max(3, idx.length + 1);
      S.shellsMax = S.shells;
      if(bossWave){ S.floats.push({x:W / 2, y:horizon() + 10, t:"THE GHOST BUCK APPROACHES", l:150, big:true}); return; }
      const ev = (from, p) => S.wave > 0 && R() < chance(from, p);
      if(ev(2, .3)){ const [x, d] = side(), v = R(); S.ents.push({id:"gary", kind:"gary", x, z:.2 + R() * .45, dir:d, delay:40 + Math.round(R() * 80), state:"wait", phase:0,
        atv: v < .25 && lv >= 3, thermos: v > .7, speed: v < .25 && lv >= 3 ? 24 : 11, fallT:0, talkT:0, talk:"", hop:0, life:0}); }
      if(ev(3, .45)){ const sub = ["skunk", "porcupine", "cow"][Math.floor(R() * 3)], [x, d] = side();
        S.ents.push({id:"c" + S.wave, kind:"critter", sub, x, z:.3 + R() * .6, dir:d, delay:20 + Math.round(R() * 120), state:"wait", phase:0, speed: sub === "cow" ? 5 : 7, talkT:0, talk:"", hop:0, life:0}); }
      if(ev(4, .25)){ const [x, d] = side(); S.ents.push({id:"m" + S.wave, kind:"critter", sub:"moose", x, z:.1 + R() * .4, dir:d, delay:30 + Math.round(R() * 100), state:"wait", phase:0, speed:9, talkT:0, talk:"", hop:0, life:0}); }
      if(ev(4, .5)){ const b = BUSHES[Math.floor(R() * BUSHES.length)]; S.ents.push({id:"darren", kind:"darren", x:b.x, z:2, dir: b.x < 50 ? 1 : -1, delay:50 + Math.round(R() * 90), state:"wait", rise:0, t:0, shots:0, talkT:0, talk:"", hop:0, life:0}); }
      if(ev(5, .35)){ const [x, d] = side(); S.ents.push({id:"truck", kind:"truck", x: d > 0 ? -22 : W + 22, z:.04, dir:d, delay:30 + Math.round(R() * 120), state:"wait", t:0, phase:0, talkT:0, talk:"", hop:0, life:0}); }
      if(lv >= 5 && (lv === 5 || lv >= 8) && R() < .5) S.fog = 1;
      if(ev(5, .3)){ const [x, d] = side(); S.ents.push({id:"e" + S.wave, kind:"critter", sub:"eagle", x, z:.5, y: 14 + R() * (horizon() - 30), dir:d, delay:20 + Math.round(R() * 150), state:"wait", phase:0, speed:15, talkT:0, talk:"", hop:0, life:0}); }
      if(ev(6, .55)){ S.ents.push({id:"ufo", kind:"ufo", x:R() * W, y:-10, z:3, dir:1, delay:70 + Math.round(R() * 90), state:"wait", talkT:0, talk:"", hop:0, life:0, fallT:0}); S.shells++; S.shellsMax = S.shells; }
      if(ev(7, .3)){ const [x, d] = side(); S.ents.push({id:"sq", kind:"critter", sub:"squatch", x, z:.01, dir:d, delay:30 + Math.round(R() * 150), state:"wait", phase:0, speed:3.5, talkT:0, talk:"", hop:0, life:0}); }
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
  // what Darren, the trucks, the Sasquatch and the UFO go after (nobody steals the Ghost Buck but you)
  const liveDeer = () => S.ents.filter(e => e.kind === "deer" && !e.boss && (e.state === "run" || e.state === "bolt"));
  S.step = () => {
    S.tick++;
    if(S.flash > 0) S.flash--;
    if(S.stink > 0) S.stink--;
    if(S.done){ stepFx(); for(const e of S.ents) if(e.state === "dead" || e.state === "down") e.fallT += DT; return; }
    if(S.gap > 0){ if(--S.gap === 0) S.startWave(); stepFx(); return; }
    S.waveT++;
    let active = 0;
    for(const e of S.ents){
      if(e.talkT > 0) e.talkT--;
      if(e.kind === "decoy") continue;
      if(e.state === "wait"){
        if(--e.delay <= 0){
          e.state = e.kind === "gary" || e.kind === "critter" ? "walk" : e.kind === "darren" ? "pop" : e.kind === "ufo" ? "in" : "run";   // trucks drive in "run" too
          if(e.kind === "gary") say(e, pick(e.atv ? LINES.garyAtv : LINES.gary), 120);
          else if(e.kind === "darren") say(e, pick(LINES.darrenPop), 70);
          else if(e.kind === "deer") say(e, e.line || null, 120);
        }
        if(e.kind !== "deer" || e.state !== "wait" || true) active += e.kind === "deer" || e.state !== "wait" ? 1 : 0;
        continue;
      }
      if(e.state === "dead" || e.state === "down"){ e.fallT += DT; if(e.kind === "ufo"){ e.y += 40 * DT; e.x += 10 * DT;
        if(e.y > horizon()){ e.state = "gone"; smoke(e.x, horizon());
          // crashed saucers get collected by special agents in a black SUV
          const wx = Math.max(12, Math.min(W - 12, e.x)), fromLeft = wx > W / 2;
          S.ents.push({id:"wreck", kind:"wreck", x:wx, z:.02, dir:1, state:"lie", life:0, talkT:0, talk:"", hop:0});
          S.ents.push({id:"mib", kind:"mib", x: fromLeft ? -22 : W + 22, z:.05, dir: fromLeft ? 1 : -1, state:"drive", t:0, life:0, target:wx, talkT:0, talk:"", hop:0});
        } else active++; } continue; }
      if(e.state === "gone") continue;
      active++; e.life++;
      if(e.life > 1500 && e.kind !== "deer"){ e.state = "gone"; continue; }
      if(e.kind === "dnr"){
        if(e.state === "walk"){ e.x += e.dir * 9 * DT; e.phase += .18; if(Math.abs(e.x - W / 2) < 2){ e.state = "stand"; e.t = 0; say(e, pick(LINES.dnr), 400); } }
        else if(++e.t > 210){ S.done = true; return; }
        continue;
      }
      if(e.kind === "gary"){
        if(e.state === "stomp"){ e.fallT += DT; e.x += e.dir * (e.atv ? 30 : 20) * DT; e.phase += .5; }
        else if(e.pauseT > 0){ e.pauseT--; }   // stopped to share some wisdom
        else {
          e.x += e.dir * e.speed * DT; e.phase += .18;
          if(e.life === 90 && !e.atv && e.x > 10 && e.x < W - 10){ if(R() < .75){ say(e, pick(LINES.wisdom), 200); e.pauseT = 140; } else say(e, pick(LINES.garyMore), 100); }
        }
        if(e.x < -16 || e.x > W + 16) e.state = "gone";
        continue;
      }
      if(e.kind === "critter" && e.sub === "squatch" && e.state !== "flee"){
        if(e.state === "walk"){
          e.x += e.dir * e.speed * DT; e.phase += .1;
          const tg = liveDeer().filter(d => Math.abs(d.x - e.x) < 40)[0];
          if(tg){ e.state = "charge"; e.target = tg; say(e, pick(LINES.squatchGrab), 90); }
          if(e.x < -16 || e.x > W + 16) e.state = "gone";
        } else if(e.state === "charge"){
          const t = e.target;
          if(!t || !(t.state === "run" || t.state === "bolt")){ e.state = "walk"; e.target = null; }
          else {
            e.dir = t.x > e.x ? 1 : -1; e.x += e.dir * Math.max(26, t.speed * 1.4) * DT; e.z += Math.max(-.012, Math.min(.012, t.z - e.z)); e.phase += .35;
            if(Math.abs(t.x - e.x) < 4 && Math.abs(t.z - e.z) < .05){
              t.state = "carried"; t.carrier = e; e.state = "carry"; e.dir = e.x < W / 2 ? -1 : 1;
              say(t, pick(LINES.squatchDeer), 140); S.floats.push({x:t.x, y:groundY(t.z) + 4, t:"SQUATCHED!", l:80, bad:true});
            }
          }
        } else if(e.state === "carry"){
          const t = e.target; e.x += e.dir * 22 * DT; e.phase += .35;
          if(t && t.state === "carried"){ t.x = e.x + e.dir * 1; t.z = e.z; t.hop = 14 * scaleAt(e.z); t.dir = e.dir; }
          if(e.x < -18 || e.x > W + 18){ e.state = "gone"; if(t && t.state === "carried"){ t.state = "gone"; if(S.cfg.mode === "solo" && t.slot != null) S.tally[t.slot] = "stolen"; } }
        }
        continue;
      }
      if(e.kind === "wreck"){ if(e.life % 12 === 0) S.parts.push({x:e.x + (Math.random() - .5) * 2, y:groundY(e.z) - 2, vx:(Math.random() - .5) * 2, vy:-4, l:80, r:.8, smoke:true}); continue; }
      if(e.kind === "mib"){
        // the black SUV: pulls up by the wreck, two agents load it, nothing to see here
        if(e.state === "drive"){ const stopAt = e.target - e.dir * 12; e.x += e.dir * 36 * DT; if((e.dir > 0 && e.x >= stopAt) || (e.dir < 0 && e.x <= stopAt)){ e.x = stopAt; e.state = "park"; e.t = 0; } }
        else if(e.state === "park"){ e.t++;
          if(e.t === 15) say(e, pick(LINES.mib), 130);
          if(e.t === 110){ const w = S.ents.find(x => x.kind === "wreck" && x.state === "lie"); if(w) w.state = "gone"; }
          if(e.t > 140){ e.state = "leave"; e.t = 0; e.dir *= -1; } }
        else if(e.state === "leave" || e.state === "hit"){ e.x += e.dir * 45 * DT; if(e.x < -25 || e.x > W + 25){ e.state = "gone"; const w = S.ents.find(x => x.kind === "wreck" && x.state === "lie"); if(w) w.state = "gone"; } }
        continue;
      }
      if(e.kind === "truck"){
        // a pickup cruising the back road: stops when it spots a deer, someone leans out the window, bang, gone
        if(e.state === "run"){ e.x += e.dir * 28 * DT;
          const tg = liveDeer().filter(d => Math.abs(d.x - e.x) < 30)[0];
          if(tg && e.x > 8 && e.x < W - 8){ e.state = "stop"; e.t = 0; say(e, pick(LINES.truckIn), 80); }
          if(e.x < -25 || e.x > W + 25) e.state = "gone"; }
        else if(e.state === "stop"){ e.t++;
          const tg = liveDeer().sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0];
          if(!tg && e.t > 40){ e.state = "leave"; }
          else if(tg && e.t > 45){ e.flashT = 8; steal(tg, "ROAD HUNTED!"); say(e, pick(LINES.truck), 110); e.state = "leave"; e.t = 0; } }
        else if(e.state === "leave" || e.state === "hit"){ e.t++; if(e.t > 30) e.x += e.dir * 40 * DT; if(e.x < -25 || e.x > W + 25) e.state = "gone"; }
        if(e.flashT > 0) e.flashT--;
        continue;
      }
      if(e.kind === "critter"){
        const deerLeft = S.ents.some(d => d.kind === "deer" && (d.state === "run" || d.state === "bolt" || d.state === "wait" || d.state === "beam"));
        if(!deerLeft && e.state === "walk"){ e.state = "flee"; e.dir = e.x < W / 2 ? -1 : 1; }
        const v = e.state === "flee" ? Math.max(e.speed * 3, 18) : e.speed; e.x += e.dir * v * DT; e.phase += .12 + v * .01; if(e.puff > 0) e.puff--;
        if(e.x < -16 || e.x > W + 16 || (e.sub === "eagle" && e.y < -10)) e.state = "gone";
        if(e.sub === "eagle" && e.state === "flee") e.y -= 12 * DT;
        continue;
      }
      if(e.kind === "darren"){
        e.t++;
        // Darren doesn't miss: up quick, short aim, and he'll take a second deer if there is one
        if(e.state === "pop"){ e.rise = Math.min(1, e.rise + .07); if(e.t > 30){ e.state = "aim"; e.t = 0; } }
        else if(e.state === "aim"){
          const tg = liveDeer().sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0];
          if(!tg && e.t > 90){ e.state = "duck"; e.t = 0; }
          else if(tg){ e.dir = tg.x > e.x ? 1 : -1; if(e.t > (e.shots ? 28 : 38)){ e.flashT = 8; steal(tg, "DARREN'D!"); e.shots++; say(e, pick(LINES.darren), 100); e.t = 0; if(e.shots >= 2){ e.state = "duck"; e.t = -40; } } }
        }
        else if(e.state === "duck" || e.state === "hit"){ if(e.t > 0) e.rise = Math.max(0, e.rise - .05); if(e.rise <= 0 && e.t > 0) e.state = "gone"; }
        if(e.flashT > 0) e.flashT--;
        continue;
      }
      if(e.kind === "ufo"){
        if(e.state === "in"){
          if(!e.target || e.target.state === "dead" || e.target.state === "gone"){ const l = liveDeer(); e.target = l.length ? l[Math.floor(R() * l.length)] : null; }
          if(!e.target){ if(e.life > 400) e.state = "leave"; continue; }
          const t = e.target, hy = Math.max(16, groundY(t.z) - 30 * scaleAt(t.z) - 8);
          e.x += Math.max(-1.3, Math.min(1.3, t.x - e.x)); e.y += (hy - e.y) * .12;
          if(Math.abs(t.x - e.x) < 2 && Math.abs(hy - e.y) < 2){ e.state = "beam"; e.beamOn = true; t.state = "beam"; t.hop = 0; t.hopV = 0; say(t, pick(LINES.beam), 140); }
        } else if(e.state === "beam"){
          const t = e.target;
          if(!t || t.state !== "beam"){ e.beamOn = false; e.state = "leave"; continue; }
          t.hop += 10 * DT; t.x += (e.x - t.x) * .05;
          if(groundY(t.z) - t.hop < e.y + 6){ t.state = "gone"; t.abducted = true; e.beamOn = false; e.state = "leave"; if(cfg.mode === "solo" && t.slot != null) S.tally[t.slot] = "abducted"; }
        } else if(e.state === "leave"){ e.y -= 60 * DT; e.x += 30 * DT; if(e.y < -15) e.state = "gone"; }
        continue;
      }
      // deer
      if(e.state === "beam" || e.state === "carried") continue;
      let v = e.speed;
      if(e.state === "bolt") v *= 1.9;
      if(e.jukeT > 0){ e.jukeT--; v *= 1.8; }
      if(e.style === "sneak" && e.state === "run"){
        if(e.pausedT > 0){ e.pausedT--; v = 0; }
        else if(R() < .012) e.pausedT = 30 + Math.floor(R() * 40);
      }
      if(e.style === "zig" || e.state === "bolt"){
        if(--e.nextTurn <= 0){ e.tz = Math.max(.05, Math.min(.98, e.z + (R() - .5) * .7)); e.nextTurn = (M("rut") || e.boss ? 18 : 35) + R() * (M("rut") || e.boss ? 25 : 50); }
        e.z += (e.tz - e.z) * .04;
      }
      if(e.style === "sprint" && e.hop <= 0 && R() < .03) e.hopV = 14 + R() * 8;
      if(e.hopV || e.hop > 0){ e.hop += e.hopV * DT; e.hopV -= 60 * DT; if(e.hop <= 0){ e.hop = 0; e.hopV = 0; } }
      e.x += e.dir * v * DT; e.phase += v ? .12 + v * .012 : 0;
      if(e.state === "run" && e.life > 60 && (e.x < 4 && e.dir < 0 || e.x > W - 4 && e.dir > 0) && e.life < 260) e.dir *= -1;
      if((M("rut") || e.boss) && e.state === "run" && e.jukeT <= 0 && R() < (e.boss ? .012 : .006) && e.x > 10 && e.x < W - 10){ e.dir *= -1; e.jukeT = 24; }
      if(e.state === "run" && e.life > (e.boss ? 900 : M("last") ? 330 : 600)) bolt(e);
      if(e.x < -14 || e.x > W + 14){ e.state = "gone"; escaped(e); }
    }
    if(S.shells <= 0) for(const e of S.ents) if(e.kind === "deer" && (e.state === "run" || e.state === "wait")) bolt(e, true);
    stepFx();
    if(!active && !S.busted) endWave();
  };
  function bolt(e, laugh){
    if(e.state === "wait"){ e.state = "gone"; escaped(e); return; }
    e.state = "bolt"; e.pausedT = 0; e.dir = e.x < W / 2 ? -1 : 1;
    if(laugh) say(e, pick(LINES.escape), 90);
  }
  function escaped(e){
    if(e.kind !== "deer") return;
    if(e.doe) return;
    if(S.cfg.mode === "solo"){ if(!S.tally[e.slot]) S.tally[e.slot] = "miss"; }
    else if(S.pts[e.id] != null) S.pts[e.id] += 100;
  }
  function steal(e, label){
    e.state = "dead"; e.fallT = 0; e.hop = 0; blood(e); say(e, pick(LINES.hit), 110); e.stolen = true;
    if(S.cfg.mode === "solo" && e.slot != null) S.tally[e.slot] = "stolen";
    S.floats.push({x:e.x, y:groundY(e.z) + 4, t:label || "STOLEN!", l:70, bad:true});
  }
  S.steal = steal;
  function endWave(){
    if(S.cfg.mode !== "solo" && S.waveKills && S.waveKills === S.ents.filter(e => e.kind === "deer").length) S.hpts += 200;
    S.gap = 70;
    if(S.wave + 1 >= S.waves.length){ S.done = true; S.gap = 0; }
  }
  function stepFx(){
    for(const p of S.parts){ p.x += p.vx * DT; p.y += p.vy * DT; p.vy += (p.smoke ? -6 : 70) * DT; p.l--; if(!p.smoke && !p.puff && p.y > p.gy){ p.l = 0; S.pools.push({x:p.x, y:p.gy, r:.5 + Math.random() * .8}); } }
    S.parts = S.parts.filter(p => p.l > 0);
    for(const f of S.floats){ f.y -= 6 * DT; f.l--; }
    S.floats = S.floats.filter(f => f.l > 0);
    if(S.pools.length > 160) S.pools.splice(0, S.pools.length - 160);
  }
  function blood(e, big){
    const s = scaleAt(e.z), cx = e.x, cy = groundY(e.z) - 8 * s - e.hop, gy = groundY(e.z) + .5;
    for(let i = 0; i < (big ? 44 : 28); i++){
      const a = Math.random() * TAU, sp = 6 + Math.random() * (big ? 30 : 22);
      S.parts.push({x:cx, y:cy, vx:Math.cos(a) * sp, vy:Math.sin(a) * sp - 12, l:50 + Math.random() * 30, gy: gy + Math.random() * 2, r:.3 + Math.random() * .55 * s});
    }
  }
  function puff(x, y, col){ for(let i = 0; i < 16; i++){ const a = Math.random() * TAU, sp = 4 + Math.random() * 10; S.parts.push({x, y, vx:Math.cos(a) * sp, vy:Math.sin(a) * sp, l:40, r:.5 + Math.random() * .6, puff:true, col}); } }
  function smoke(x, y){ for(let i = 0; i < 24; i++) S.parts.push({x: x + (Math.random() - .5) * 4, y, vx:(Math.random() - .5) * 4, vy:-4 - Math.random() * 6, l:90 + Math.random() * 60, r:1 + Math.random() * 1.5, smoke:true}); }
  S.kill = (e, zone) => {
    if(e.boss && e.hp > 1){
      e.hp--; blood(e); e.jukeT = 30; e.dir *= -1; e.speed *= 1.08; S.flash = 6;
      say(e, pick(LINES.bossHit), 90);
      S.floats.push({x:e.x, y:groundY(e.z) + 4, t:"HIT! " + e.hp + " more", l:70, big:true});
      return;
    }
    if(e.doe){ e.state = "dead"; e.fallT = 0; e.hop = 0; blood(e); penalty(e, "doe", LINES.doeHit); return; }
    e.state = "dead"; e.fallT = 0; e.hop = 0; e.hopV = 0; blood(e, zone === "head"); S.waveKills++;
    say(e, pick(zone === "head" ? LINES.head : zone === "heart" ? LINES.heart : LINES.hit), 130);
    const mult = zone === "head" ? 3 : zone === "heart" ? 2 : 1, label = zone === "head" ? "HEADSHOT! " : zone === "heart" ? "HEART SHOT! " : "";
    if(S.cfg.mode === "solo"){
      S.tally[e.slot] = "hit";
      const p = Math.round((100 + (e.buck ? 50 : 0)) * lv * mult * (e.golden ? 5 : 1) * (e.spike ? 1.5 : 1) * (e.boss ? 20 : 1)); S.score += p;
      S.floats.push({x:e.x, y:groundY(e.z) + 4, t:(e.boss ? "GHOST BUCK DOWN! " : e.golden ? "GOLDEN! " : "") + label + "+" + p, l:90, big: mult > 1 || e.golden || e.boss});
    } else {
      S.alive.delete(e.id); S.hpts += 100 * mult;
      S.floats.push({x:e.x, y:groundY(e.z) + 4, t:label + "+" + 100 * mult, l:75, big: mult > 1});
    }
  };
  function penalty(e, key, lines){
    const p = (PENALTY[key] || 200) * lv;
    S.score = Math.max(0, S.score - p);
    S.floats.push({x:e.x, y:(e.kind === "critter" && e.sub === "eagle" ? e.y + 5 : e.kind === "darren" ? bushY() - 4 : groundY(Math.min(1, e.z)) + 3), t:"−" + p, l:75, bad:true});
    say(e, pick(lines), 140);
    if(S.cfg.mode !== "solo") return;
    S.strikes++;
    if(S.strikes >= S.maxStrikes && !S.busted){
      S.busted = true;
      const fromLeft = e.x > W / 2;
      S.ents.push({id:"dnr", kind:"dnr", x: fromLeft ? -10 : W + 10, z:.75, dir: fromLeft ? 1 : -1, state:"walk", phase:0, t:0, talkT:0, talk:"", hop:0, life:0});
      for(const d of S.ents) if(d.kind === "deer" && (d.state === "run" || d.state === "wait")) bolt(d, true);
    } else S.floats.push({x:W / 2, y:horizon() - 14, t:"⚠ " + (LINES.strike[S.strikes - 1] || "Careful…"), l:110, small:true});
  }
  // where a shot lands: which thing (and which part of a deer) gets hit; force = deer the hunter hit at this tick (for replays)
  function hitTest(x, y){
    const live = S.ents.filter(e => ["run", "bolt", "walk", "beam", "pop", "aim", "in", "carried", "charge", "carry", "stop", "drive", "park", "decoy"].includes(e.state)).sort((a, b) => b.z - a.z);
    for(const e of live){
      if(e.kind === "ufo"){ if(((x - e.x) / 9.5) ** 2 + ((y - e.y + 1) / 4.2) ** 2 < 1) return {e}; continue; }
      if(e.kind === "darren"){ const p = darrenPos(e); if(Math.abs(x - p.x) < 3.6 && y > p.y - 23 && y < bushY() - 3) return {e}; continue; }
      if(e.kind === "truck" || e.kind === "mib"){ const s = scaleAt(e.z), gy = groundY(e.z); if(Math.abs(x - e.x) < 13 * s && y < gy + 1 && y > gy - 14 * s) return {e}; continue; }
      if(e.kind === "wreck") continue;
      if(inBush(x, y)) continue;
      let s = scaleAt(e.z); const gy = groundY(e.z) - e.hop;
      if(e.kind === "gary"){ if(Math.abs(x - e.x) < (e.atv ? 8 : 4.4) * s && y < gy + 1 && y > gy - 24 * s) return {e}; continue; }
      if(e.kind === "critter"){
        if(e.sub === "eagle"){ if(((x - e.x) / 8.5) ** 2 + ((y - e.y) / 5) ** 2 < 1) return {e}; continue; }
        const box = {moose:[0, -14, 11, 7.5], cow:[1, -9, 9, 5], skunk:[-1, -3.5, 5, 3.4], porcupine:[0, -3, 4.6, 3.2], squatch:[0, -14, 4.6, 13]}[e.sub];
        const cx = e.x + e.dir * box[0] * s, cy = gy + box[1] * s, pad = 1.3;
        if(((x - cx) / (box[2] * s * pad)) ** 2 + ((y - cy) / (box[3] * s * pad)) ** 2 < 1) return {e};
        continue;
      }
      if(e.kind === "decoy"){ const ds = s * (e.sz || 1); if(((x - e.x) / (8 * ds)) ** 2 + ((y - (gy - 9.5 * ds)) / (6.5 * ds)) ** 2 < 1) return {e}; continue; }
      // deer: head, then heart (just behind the front leg), then the rest of the body
      if(e.sz) s *= e.sz;
      const hx = e.x + e.dir * 9.8 * s, hy = gy - 14.8 * s;
      if(Math.hypot(x - hx, y - hy) < 2.9 * s) return {e, zone:"head"};
      const kx = e.x + e.dir * 3.9 * s, ky = gy - 7.6 * s;
      if(Math.hypot(x - kx, y - ky) < 2.1 * s) return {e, zone:"heart"};
      if(((x - e.x) / (7.6 * s)) ** 2 + ((y - (gy - 8.4 * s)) / (4.3 * s)) ** 2 < 1 || Math.hypot(x - (e.x + e.dir * 6.5 * s), y - (gy - 11.5 * s)) < 2.2 * s) return {e, zone:"body"};
    }
    return null;
  }
  S.shoot = (x, y, force) => {
    if(S.done || S.gap > 0 || S.shells <= 0 || S.busted) return null;
    if(!force && cfg.mode === "solo"){
      if(S.wind){ const far = Math.max(0, Math.min(1, (nearY() - y) / (nearY() - horizon()))); x += S.wind * (.25 + .75 * far); }
      if(M("jitter")){ const a = Math.random() * TAU, r = Math.random() * Math.min(4.5, 1.6 + lv * .015); x += Math.cos(a) * r; y += Math.sin(a) * r; }
    }
    S.shells--; S.flash = 4; S.shots.push([S.tick, +x.toFixed(1), +y.toFixed(1)]);
    S.floats.push({x, y, t:"✕", l:16, mark:true});
    let h = hitTest(x, y);
    if(force){ const t = S.ents.find(e => force.includes(e.id) && e.kind === "deer" && (e.state === "run" || e.state === "bolt" || e.state === "beam")); h = t ? {e:t, zone: h && h.e === t ? h.zone : "body"} : null; }
    const e = h && h.e;
    if(e){
      if(e.kind === "decoy"){ e.wobble = 30; say(e, pick(LINES.decoy), 80); S.floats.push({x:e.x, y:groundY(e.z) + 4, t:"DECOY", l:60, bad:true}); }
      else if(e.kind === "deer"){ S.kill(e, h.zone); if(e.state === "dead") S.hits.push([e.id, S.tick]); }
      else if(e.kind === "gary"){ e.state = "stomp"; e.hatOff = true; e.fallT = 0; e.dir = e.x < W / 2 ? -1 : 1; penalty(e, "gary", LINES.garyHit); }
      else if(e.kind === "darren"){ e.state = "hit"; e.hatOff = true; e.t = 1; penalty(e, "darren", LINES.darrenHit); }
      else if(e.kind === "truck"){ e.state = "hit"; e.t = 0; e.dented = true; penalty(e, "truck", LINES.truckHit); }
      else if(e.kind === "mib"){ e.state = "hit"; e.dented = true; e.dir = e.x < W / 2 ? -1 : 1; penalty(e, "mib", LINES.mibHit); }
      else if(e.kind === "ufo"){
        e.state = "down"; e.fallT = 0; e.beamOn = false; say(e, pick(LINES.ufoHit), 100);
        if(e.target && e.target.state === "beam"){ e.target.state = "run"; e.target.hopV = 0; say(e.target, "I'm free! Thanks… wait, YOU?", 100); }
        const p = 500 * lv; S.score += p; S.floats.push({x:e.x, y:e.y + 6, t:"UFO DOWN! +" + p, l:80, big:true}); smoke(e.x, e.y);
      } else if(e.kind === "critter"){
        if(e.sub === "squatch" && e.target && e.target.state === "carried"){ const t = e.target; t.state = "run"; t.hopV = 0; t.carrier = null; say(t, "I'm free! …wait, YOU shot at us?", 100); }
        e.state = "flee"; e.puff = 40; e.dir = e.x < W / 2 ? -1 : 1;
        if(e.sub === "skunk") S.stink = 200;
        puff(e.x, e.sub === "eagle" ? e.y : groundY(e.z) - 4 * scaleAt(e.z), e.sub === "eagle" ? "#fafafa" : e.sub === "porcupine" ? "#d7ccc8" : "#fff");
        penalty(e, e.sub, LINES[e.sub]);
      }
    } else {
      if(inBush(x, y)) S.floats.push({x, y: y - 4, t: pick(LINES.shrub), l:70, small:true});
      for(const d of S.ents){
        if(d.kind !== "deer" || !(d.state === "run" || d.state === "bolt")) continue;
        const s = scaleAt(d.z), dd = Math.hypot(x - d.x, y - (groundY(d.z) - 9 * s - d.hop));
        if(dd < 14 * s){ if(S.dodges[d.id] != null){ S.dodges[d.id]++; S.pts[d.id] += 25; } if(!(d.talkT > 40)) say(d, pick(LINES.dodge), 70); }
      }
    }
    return e;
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
  // drifting clouds
  const T = THEMES[theme];
  for(const c of clouds){
    c.x += c.v * DT; if(c.x > W + 30) c.x = -30;
    const cy = Math.min(c.y, horizon() - 22);
    ctx.fillStyle = T.cloud;
    for(let i = 0; i < 5; i++){ ctx.beginPath(); ctx.ellipse(c.x + (i - 2) * c.w * .22, cy - Math.sin(i * 1.3) * c.w * .08, c.w * .24, c.w * .14, 0, 0, TAU); ctx.fill(); }
  }
  if(!S){ ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fg, 0, 0); return; }
  for(const p of S.pools){ ctx.fillStyle = "rgba(120,0,0,.85)"; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 1.6, p.r * .6, 0, 0, TAU); ctx.fill(); }
  const vis = S.ents.filter(e => e.state !== "wait" && e.state !== "gone");
  const ground = vis.filter(e => e.kind === "deer" || e.kind === "decoy" || e.kind === "gary" || e.kind === "dnr" || e.kind === "truck" || e.kind === "mib" || e.kind === "wreck" || (e.kind === "critter" && e.sub !== "eagle")).sort((a, b) => a.z - b.z);
  for(const e of ground) (e.kind === "deer" || e.kind === "decoy") ? drawDeer(ctx, e) : e.kind === "gary" ? drawGary(ctx, e) : e.kind === "dnr" ? drawDnr(ctx, e) : e.kind === "truck" ? drawTruck(ctx, e) : e.kind === "mib" ? drawMib(ctx, e) : e.kind === "wreck" ? drawWreck(ctx, e) : drawCritter(ctx, e);
  for(const p of S.parts){
    if(p.smoke){ ctx.fillStyle = "rgba(90,90,90," + Math.min(.5, p.l / 200) + ")"; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (2 - p.l / 150), 0, TAU); ctx.fill(); continue; }
    ctx.fillStyle = p.puff ? p.col : "#b71c1c"; ctx.globalAlpha = p.puff ? p.l / 40 : 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  }
  for(const e of vis) if(e.kind === "darren") drawDarren(ctx, e);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fg, 0, 0); ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
  if(S.fog){
    ctx.save(); ctx.beginPath(); ctx.rect(0, horizon() - 8, W, nearY() - horizon() + 20); ctx.clip();
    for(let i = 0; i < 6; i++){
      const fx = ((S.tick * (.05 + i * .02) + i * 37) % 160) - 30, fy = horizon() + 4 + i * (nearY() - horizon()) / 6;
      const fgr = ctx.createRadialGradient(fx, fy, 2, fx, fy, 40); fgr.addColorStop(0, "rgba(235,238,240,.6)"); fgr.addColorStop(1, "rgba(235,238,240,0)");
      ctx.fillStyle = fgr; ctx.fillRect(fx - 40, fy - 40, 80, 80);
    }
    ctx.fillStyle = "rgba(225,230,232,.25)"; ctx.fillRect(0, horizon() - 10, W, nearY() - horizon() + 20);
    ctx.restore();
  }
  for(const e of vis) if(e.kind === "dnr" && S.fog) drawDnr(ctx, e);
  if(theme === "night"){ ctx.fillStyle = "rgba(4,8,30,.35)"; ctx.fillRect(0, 0, W, H); }
  const mods = S.conf && S.conf.mods;
  if(mods && mods.has("rain")){
    ctx.fillStyle = "rgba(60,70,85,.22)"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(210,225,240,.55)"; ctx.lineWidth = .18;
    const lean = (S.wind || -3) * .12;
    for(let i = 0; i < 140; i++){ const px = (i * 37.7 + S.tick * (1.3 + (i % 3) * .3) * (lean < 0 ? -1 : 1) * .6) % 120 - 10, py = (i * 53.3 + S.tick * (5 + i % 4)) % (H + 10) - 5; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + lean * 3, py + 3.2); ctx.stroke(); }
  }
  if(mods && mods.has("snow")){
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for(let i = 0; i < 110; i++){ const px = ((i * 41.3 + Math.sin(S.tick * .02 + i) * 3 + S.tick * (S.wind || 0) * .01) % 100 + 100) % 100, py = (i * 61.7 + S.tick * (.25 + (i % 5) * .08)) % (H + 4) - 2; ctx.beginPath(); ctx.arc(px, py, .25 + (i % 3) * .12, 0, TAU); ctx.fill(); }
  }
  if(S.wind){
    const wy = horizon() - 16, dir = S.wind > 0 ? 1 : -1, len = Math.min(14, Math.abs(S.wind) * 1.2);
    ctx.save(); ctx.font = "800 3.2px system-ui,sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - 13, wy - 3.6, 26, 7.2, 3.6) : ctx.rect(W / 2 - 13, wy - 3.6, 26, 7.2); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(W / 2 + 1 - dir * len / 2, wy); ctx.lineTo(W / 2 + 1 + dir * len / 2, wy); ctx.lineTo(W / 2 + 1 + dir * (len / 2 - 1.6), wy - 1.4); ctx.moveTo(W / 2 + 1 + dir * len / 2, wy); ctx.lineTo(W / 2 + 1 + dir * (len / 2 - 1.6), wy + 1.4); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText("Wind", W / 2 - 12, wy + 1.1);
    ctx.restore();
  }
  for(const e of vis){ if(e.kind === "ufo") drawUfo(ctx, e); else if(e.kind === "critter" && e.sub === "eagle") drawCritter(ctx, e); }
  // names (party) and speech
  for(const e of vis){
    let top;
    if(e.kind === "ufo") top = e.y - 6;
    else if(e.kind === "darren") top = darrenPos(e).y - 25;
    else if(e.kind === "critter" && e.sub === "eagle") top = e.y - 4;
    else { const s = scaleAt(e.z); top = groundY(e.z) - e.hop - ({gary:24, dnr:24, truck:16, mib:16, wreck:6, critter: e.sub === "moose" ? 28 : e.sub === "squatch" ? 30 : e.sub === "cow" ? 16 : 8}[e.kind] || 18) * s; }
    if((e.n && e.state !== "dead") || e.kind === "gary" || e.kind === "darren" || e.kind === "dnr" || (e.kind === "mib" && e.state === "park")){
      const label = e.kind === "gary" ? "Uncle Gary" : e.kind === "darren" ? "Cousin Darren" : e.kind === "dnr" ? "Conservation Officer" : e.kind === "mib" ? "Special Agents" : e.n + (opts && opts.me === e.id ? " (you)" : "");
      ctx.font = "800 2.8px system-ui,sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = .6; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.fillStyle = opts && opts.me === e.id ? "#ffcc80" : "#fff";
      if(e.kind !== "darren" || e.rise > .5){ ctx.strokeText(label, e.x, top - 1); ctx.fillText(label, e.x, top - 1); }
    }
    if(e.boss && e.state !== "dead"){ for(let i = 0; i < e.hp; i++){ ctx.fillStyle = "#e53935"; ctx.beginPath(); ctx.arc(e.x - (e.hp - 1) * 1.4 + i * 2.8, top - 1.5, .9, 0, TAU); ctx.fill(); } }
    if(e.talkT > 0 && e.talk) bubble(ctx, e.x, top - 3.5, e.talk);
  }
  for(const f of S.floats){
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if(f.mark){ ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = .5; ctx.beginPath(); ctx.arc(f.x, f.y, 2.5 + (16 - f.l) * .15, 0, TAU); ctx.stroke(); continue; }
    ctx.font = (f.small ? "700 3px " : f.big ? "900 5.2px " : "900 4.4px ") + "system-ui,sans-serif"; ctx.lineWidth = .7; ctx.strokeStyle = "rgba(0,0,0,.7)";
    ctx.fillStyle = f.bad ? "#ff8a65" : f.small ? "#fff" : f.big ? "#fff176" : "#ffd54f";
    const hw = ctx.measureText(f.t).width / 2 + 1, fx = Math.max(hw, Math.min(W - hw, f.x)); ctx.strokeText(f.t, fx, f.y); ctx.fillText(f.t, fx, f.y);
  }
  if(S.stink > 0){ ctx.fillStyle = "rgba(120,170,40," + Math.min(.4, S.stink / 300) + ")"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(90,140,30," + Math.min(.6, S.stink / 200) + ")"; ctx.lineWidth = .6;
    for(let i = 0; i < 5; i++){ const x = 12 + i * 19, y = H * .55 + Math.sin(S.tick * .05 + i) * 4; ctx.beginPath(); for(let j = 0; j < 12; j++) ctx.lineTo(x + Math.sin(j + S.tick * .1) * 1.5, y - j * 2); ctx.stroke(); } }
  if(S.busted){ const on = (S.tick >> 4) % 2; ctx.fillStyle = on ? "rgba(255,40,40,.16)" : "rgba(40,90,255,.16)"; ctx.fillRect(0, 0, W, H); }
  if(S.flash > 0){ ctx.fillStyle = "rgba(255,255,240," + S.flash * .09 + ")"; ctx.fillRect(0, 0, W, H); }
}

// ---------- silent on purpose: no sound and no vibration, so the game never spooks real deer ----------
function bang(){}

// ---------- running state ----------
let sim = null, mode = "menu", loopOn = false, acc = 0, lastT = 0, level = 1, total = 0, strikes = 0, onDone = null, replay = null, myDeer = null, paused = false;
function hud(){
  const S = sim;
  $("gmScore").innerHTML = "<small>Score</small>" + (mode === "solo" ? total + (S ? S.score : 0) : mode === "hunt" && S ? S.hpts : party_.myPts());
  $("gmLevel").textContent = mode === "solo" ? "Level " + level + (S && S.strikes ? " · ⚠ " + S.strikes + "/" + S.maxStrikes : "") : mode === "hunt" ? "You're the hunter" : mode === "deer" ? "You're a deer" : mode === "watch" ? "Replay" : "";
  $("gmLevel").hidden = !$("gmLevel").textContent;
  const sh = $("gmShells"), ta = $("gmTally");
  const showSh = S && (mode === "solo" || mode === "hunt" || mode === "watch");
  sh.hidden = !showSh; ta.hidden = !(S && mode === "solo");
  if(showSh){ const max = mode === "solo" ? (S.shellsMax || 3) : Math.max(S.shells, sh.childElementCount, 2); let h = ""; for(let i = 0; i < max; i++) h += '<span class="' + (i < S.shells ? "" : "used") + '"></span>'; if(sh.innerHTML !== h) sh.innerHTML = h; }
  if(S && mode === "solo"){ let h = ""; S.tally.forEach((t, i) => { h += '<i class="' + (t || "") + (i < S.quota ? " need" : "") + '"></i>'; }); if(ta.innerHTML !== h) ta.innerHTML = h; }
}
function frame(t){
  if(!loopOn) return;
  const dt = Math.min(.25, (t - (lastT || t)) / 1000); lastT = t; acc += dt;
  if(paused) acc = 0;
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
  if(!sim || replay || paused || !(mode === "solo" || mode === "hunt")) return;
  const r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) / k, y = (ev.clientY - r.top) / k;
  if(sim.done || sim.gap > 0) return;
  if(sim.shells <= 0){ sim.floats.push({x, y, t:"*click* Out of ammo!", l:50, small:true}); return; }
  bang(); sim.shoot(x, y);
});

function show(html){ card.innerHTML = html; scr.hidden = false; card.scrollTop = 0; }
function hideScr(){ scr.hidden = true; }
function toast(html, ms){
  const t = document.createElement("div"); t.className = "gm-toast"; t.innerHTML = html; root.appendChild(t);
  if(ms) setTimeout(() => t.remove(), ms); return t;
}

// ---------- solo ----------
// a checkpoint at the start of every level, so a run can be picked up again after closing the game or the app
const saveRun = () => ls.set("deerRun", {level, total, strikes, t: Date.now()});
const clearRun = () => { try{ localStorage.removeItem("deerRun"); }catch(e){} };
function soloStart(lv, carry){
  mode = "solo"; level = lv; replay = null; myDeer = null; juke.hidden = true; paused = false;
  if(carry){ total = carry.total || 0; strikes = carry.strikes || 0; }
  else if(lv === 1){ total = 0; strikes = 0; }
  lv = Math.min(MAX_LEVEL, lv); level = lv;
  const info = levelConf(lv); setTheme(info.theme);
  strikes = Math.min(strikes, info.maxStrikes - 1);   // a stricter rule starts you with room for at least one mistake
  sim = new Sim({mode:"solo", seed: (Math.random() * 4294967296) >>> 0, level: lv, strikes});
  saveRun(); hideScr();
  toast("<b>Level " + lv + " of " + MAX_LEVEL + " · " + esc(info.name) + "</b><br>Bag " + sim.quota + " of 10" + (info.boss ? ", including the Ghost Buck" : "") + ". " + esc(info.tip), 4200);
  onDone = () => soloEnd();
}
function soloEnd(){
  const S = sim, hits = S.tally.filter(x => x === "hit").length, lost = S.tally.filter(x => x === "stolen" || x === "abducted").length;
  const need = Math.max(3, S.quota - Math.floor(lost / 2));
  strikes = S.strikes;
  if(S.busted){ total += S.score; S.score = 0; gameOver("busted"); return; }
  if(S.conf.boss && S.tally[9] !== "hit"){ total += S.score; S.score = 0; gameOver("boss", hits, need); return; }
  if(hits >= need && level >= MAX_LEVEL){ total += S.score + 5000 * level; S.score = 0; gameOver("won"); return; }
  if(hits >= need){
    let bonus = hits === 10 ? 1000 * level : 0;
    total += S.score + bonus; S.score = 0;
    level++; saveRun(); level--;   // if they close now, Continue starts the next level
    show(`<h2>Level ${level} cleared</h2><p>${hits} of 10 bagged.${bonus ? " <b>Perfect! +" + bonus + "</b>" : ""}${lost ? ` ${lost} lost to ${S.tally.includes("abducted") ? "Darren and the aliens" : "Darren"}.` : ""}</p>
      <p class="sub">${esc(pick(LINES.pass))}</p>
      <p style="background:#fff3d6;border-radius:10px;padding:8px 10px"><b>Uncle Gary's ancient wisdom:</b> “${esc(pick(LINES.wisdom))}”</p>
      <p><b>Score: ${total}</b>${strikes ? ` · ⚠ ${strikes} of ${S.maxStrikes} strikes` : ""}</p>
      <p class="sub">Next up, level ${level + 1} of ${MAX_LEVEL}: <b>${esc(levelConf(level + 1).name)}</b></p>
      <button class="gb go" id="gNext">Level ${level + 1}</button><button class="gb alt" id="gQuit">Back to camp</button>`);
    $("gNext").onclick = () => soloStart(level + 1);
    $("gQuit").onclick = () => { level++; menu(); };
  } else { total += S.score; S.score = 0; gameOver("fail", hits, need); }
}
function gameOver(why, hits, quota){
  clearRun(); const quit = why === "quit";
  const list = ls.get("deerHi", []);
  const name = ls.get("deerName", "") || (party_.me().n || "");
  const qualifies = total > 0 && (list.length < 10 || total > list[list.length - 1].s);
  show(`<h2>${why === "won" ? "🏆 You beat the season!" : why === "busted" ? "Busted by the conservation officer" : why === "boss" ? "The Ghost Buck got away" : quit ? "Packed it in" : "Season's over"}</h2>
    ${why === "won" ? `<p>All ${MAX_LEVEL} levels. The Ghost Buck is on your wall, Darren is speechless, and Uncle Gary is telling everyone he taught you.</p>`
      : why === "boss" ? `<p>He vanished into the alders. ${hits} of 10 bagged, but the level needs the Ghost Buck.</p>`
      : why === "busted" ? `<p>Too many things that weren't deer. Your licence is suspended, your gun's in the truck, and Gary's telling everyone.</p>`
      : quit ? "" : `<p>Only ${hits} of 10 — you needed ${quota}. ${esc(pick(LINES.fail))}</p>`}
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

// ---------- gear shop (affiliate links: no ad code runs in the app, it's just links) ----------
const AMAZON_TAG = "nshuntingapp-20";   // Amazon.ca Associates tracking ID (e.g. "yourname-20"); links still work without one
// one list per activity; the shop shows the ticked ones, and an item two of them share is listed once
const GEAR = {
  hunt: [
    ["🦺", "Blaze orange", "blaze orange hunting vest", "Vests and hats for the required orange"],
    ["📷", "Trail cameras", "trail camera cellular", "See what's using your bait pile or trail"],
    ["🔭", "Binoculars", "hunting binoculars 10x42", "Glass the field edges at first light"],
    ["📏", "Rangefinders", "hunting rangefinder", "Know the real distance before the shot"],
    ["🦌", "Deer calls", "deer grunt call", "Grunt tubes, bleats and rattle bags"],
    ["🧴", "Scent control", "scent eliminator spray hunting", "Sprays and soaps to stay downwind of notice"],
    ["🔥", "Hand warmers", "hand warmers", "For long cold sits in the stand"],
    ["🪢", "Tree stand harness", "tree stand safety harness", "Full-body harnesses and lifelines"],
    ["🔦", "Headlamps", "headlamp rechargeable", "For the walk in before dawn and out after dark"],
    ["🔪", "Field dressing", "field dressing kit hunting", "Knives, gloves and gutting kits"],
    ["🎒", "Packs & game bags", "hunting backpack game bags", "Getting your deer out of the woods"],
    ["🧦", "Wool socks", "merino wool socks", "Warm feet for a full day out"]
  ],
  paddle: [
    ["🦺", "Paddling life jackets", "paddling life jacket PFD Transport Canada approved", "Check for the Transport Canada approval label"],
    ["🛶", "Canoe paddles", "canoe paddle", "A main paddle and a spare"],
    ["🛍️", "Dry bags", "dry bag waterproof", "Keep the sleeping bag and lunch dry"],
    ["🪢", "Throw bags", "rescue throw bag floating rope", "Floating line to reach someone in the water"],
    ["📣", "Boat safety kit", "canoe safety kit bailer whistle heaving line", "Bailer, whistle and line"],
    ["💪", "Portage yoke pads", "canoe portage yoke pads", "Easier on the shoulders between lakes"],
    ["🎣", "Rods and reels", "spinning rod and reel combo", "For fishing from the canoe"],
    ["🐟", "Trout lures", "trout lures kit", "Spinners and spoons"],
    ["⛺", "Tents", "backpacking tent", "For the campsite at the end of the day"]
  ],
  hike: [
    ["🥾", "Hiking boots", "waterproof hiking boots", "Dry feet on wet trails"],
    ["🎒", "Day packs", "hiking daypack", "Room for water, layers and food"],
    ["🥢", "Trekking poles", "trekking poles", "Steadier on slopes and crossings"],
    ["💧", "Water filters", "backpacking water filter", "For longer trips"],
    ["🩹", "First aid kits", "hiking first aid kit", "Small enough to always carry"],
    ["🐜", "Tick kit", "icaridin insect repellent tick remover", "Repellent and a tick remover"],
    ["🔦", "Headlamps", "headlamp rechargeable", "In case you're out after dark"],
    ["🧦", "Wool socks", "merino wool socks", "Warm feet for a full day out"],
    ["⛺", "Tents", "backpacking tent", "For overnight hikes"]
  ],
  sail: [
    ["🦺", "Sailing life jackets", "inflatable sailing life jacket Transport Canada approved", "Check for the Transport Canada approval label"],
    ["🧥", "Foul weather gear", "waterproof sailing jacket", "Spray and rain"],
    ["🧤", "Sailing gloves", "sailing gloves", "Save your hands on the lines"],
    ["👟", "Deck shoes", "sailing deck shoes non slip", "Grip on a wet deck"],
    ["📻", "Marine VHF radios", "handheld marine VHF radio", "Using one takes an operator's certificate"],
    ["📯", "Signal horns", "marine air horn", "To be heard in fog"],
    ["🧭", "Compasses", "hand bearing compass marine", "Bearings without a phone"],
    ["🛍️", "Dry bags", "dry bag waterproof", "Keep spare clothes dry"]
  ]
};
const gearUrl = q => "https://www.amazon.ca/s?k=" + encodeURIComponent(q) + (AMAZON_TAG ? "&tag=" + encodeURIComponent(AMAZON_TAG) : "");
// The shop is part of the map app, not the game: it opens in the app's normal panel, in the app's normal style.
function gear(){
  closeGame();
  const sh = document.getElementById("sheet");
  if(!sh) return;
  sh.dataset.mode = "gear";
  const mine = Modes.ALL.filter(m => Modes.has(m.k)), listed = new Set();
  const row = g => '<li><span class="gicon" aria-hidden="true">' + g[0] + '</span><span class="nm">' + esc(g[1]) +
    '<small>' + esc(g[3]) + '</small></span><a class="gshop" href="' + esc(gearUrl(g[2])) + '" target="_blank" rel="noopener sponsored">Shop</a></li>';
  const sections = mine.map(m => {
    const items = GEAR[m.k].filter(g => !listed.has(g[2])); items.forEach(g => listed.add(g[2]));
    return (mine.length > 1 ? '<h3 class="psub">' + m.n + '</h3>' : '') + '<ul class="plist">' + items.map(row).join("") + '</ul>';
  }).join("");
  sh.innerHTML = '<h2>' + (mine.length > 1 ? "Gear" : mine[0].n + " gear") + ' <button id="shClose" class="xbtn" aria-label="Close">×</button></h2>' +
    '<p class="note">Opens Amazon.ca in your browser. Check that an item ships from Canada before you buy.</p>' +
    (AMAZON_TAG ? '<p class="note">As an Amazon Associate I earn from qualifying purchases.</p>' : '') + sections;
  sh.hidden = false;
  sh.querySelector("#shClose").onclick = () => { if(typeof closeSheet === "function") closeSheet(); else { sh.hidden = true; sh.dataset.mode = ""; } };
}

// ---------- menu ----------
function menu(){
  mode = "menu"; sim = null; replay = null; myDeer = null; juke.hidden = true; onDone = null;
  paused = false;
  if(mp.inLobby) mpBye();
  const inParty = !!party_.me().code, run = ls.get("deerRun", null);
  show(`<h1>OH DEER!</h1>
    <p class="sub">For when the real ones won't show up. Tap to shoot. Head and heart shots pay extra. ${MAX_LEVEL} levels, a new challenge every few, and a boss every 25. Shoot too many things that aren't deer and the conservation officer shows up.</p>
    ${run ? `<button class="gb go" id="gCont">Continue — level ${run.level} · score ${run.total}</button>` : ""}
    <button class="gb ${run ? "alt" : "go"}" id="gSolo">${run ? "New hunt" : "Hunt solo"}</button>
    <button class="gb" id="gParty">${inParty ? "Play with the party" : "Play with the party (join one first)"}</button>
    <button class="gb alt" id="gHi">Trophy wall</button>
    <p class="sub" style="margin-top:12px">Party play: one hunter, everyone else is a deer. Drop in or out any time — the best deer each round becomes the next hunter.</p>
    <div class="gm-shop"><span>Not part of the game</span><button id="gGear">🛒 Shop real gear</button></div>`);
  $("gSolo").onclick = () => soloStart(1);
  if(run) $("gCont").onclick = () => soloStart(run.level, run);
  $("gParty").onclick = () => inParty ? mpEnter() : (closeGame(), document.getElementById("party").click());
  $("gHi").onclick = highScores;
  $("gGear").onclick = gear;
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
  setTheme("dawn");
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
  setTheme("dawn");
  mode = "watch"; hideScr();
  const deer = res.deer.map(d => ({id:d[0], n:d[1], style:d[2], line:d[3]}));
  replay = {shots: res.shots || [], jukes: res.jukes || [], hits: res.hits || []};
  myDeer = party_.me().id;
  sim = new Sim({mode:"party", seed:res.seed, level:1, deer});
  onDone = () => { replay = null; resultScreen(); };
}
// a deer's own view: their deer runs live and they get three jukes; the hunter's shots show up in the replay afterwards
function runDeer(m, delay){
  setTheme("dawn");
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
  if(!m || !m.g || !m.id || !Modes.hunt()) return;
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

// ---------- pause / resume (solo) ----------
function pause(){
  if(mode !== "solo" || !sim || sim.done || paused) return;
  paused = true;
  show(`<h2>Paused</h2><p>Level ${level} · score ${total + sim.score}${sim.strikes ? ` · ⚠ ${sim.strikes} of ${sim.maxStrikes} strikes` : ""}</p>
    <p class="sub">The deer are waiting. Suspiciously.</p>
    <p style="background:#fff3d6;border-radius:10px;padding:8px 10px"><b>Uncle Gary says:</b> “${esc(pick(LINES.wisdom))}”</p>
    <button class="gb go" id="gResume">Resume</button><button class="gb alt" id="gMenu">Main menu</button>`);
  $("gResume").onclick = () => { paused = false; lastT = 0; hideScr(); };
  $("gMenu").onclick = menu;   // the level checkpoint is kept, so Continue picks it back up
}
document.addEventListener("visibilitychange", () => { if(document.visibilityState === "hidden" && !root.hidden) pause(); });

// ---------- open / close ----------
function openGame(){
  if(typeof setPanel === "function") setPanel("");
  const sh = document.getElementById("sheet"); if(sh) sh.hidden = true;
  const aim = document.getElementById("aimCancel"); if(aim && !document.getElementById("aimCard").hidden) aim.click();
  root.hidden = false; resize(); startLoop();
  if(mode === "solo" && sim && !sim.done){ paused = false; pause(); }   // back from the map: pick up right where you left off
  else menu();
}
function closeGame(){
  if(mp.inLobby) mpBye();
  clearTimeout(mp.timer); clearTimeout(mp.wait);
  root.hidden = true; loopOn = false;
  if(mode === "solo" && sim && !sim.done){ paused = true; }   // keep the level as it is for when they come back
  else { sim = null; mode = "menu"; replay = null; }
  root.querySelectorAll(".gm-toast").forEach(t => t.remove());
}
$("gmX").onclick = closeGame;
addEventListener("resize", () => { if(!root.hidden) resize(); });
// the game sits under Hunting in Tools; the gear shop is there for everyone
if(window.NSHunt && NSHunt.addTool){
  NSHunt.addTool({id:"ohdeer", hunt:true, ic:"🦌", t:"Oh Deer! (game)", d:"For when the real ones won't show up", run:openGame});
  NSHunt.addTool({id:"gear", ic:"🛒", t:"Gear shop", d:"Gear for what you do, on Amazon.ca", run:gear});
}
if(typeof party !== "undefined" && party.game) party.game.hook(onGame);
addEventListener("pagehide", () => { if(mp.inLobby) mpBye(); });
window.ohDeer = {open: openGame, close: closeGame, _state: () => ({mode, sim, mp, log: gLog}), _solo: soloStart};   // handy for testing
})();
