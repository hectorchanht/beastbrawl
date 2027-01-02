#!/usr/bin/env node
/* Beastbrawl rules, economy and save pins (headless Chrome over CDP, zero npm deps). Exit 1 on any failure.
 *   node tests/game-logic.cjs [--root <dir>]      --root judges another build (a mutated one must fail)
 * Local builds only: it rewrites the save. Fails if broken:
 *  (a) save: progress survives a reload; a damaged save boots the starter team instead of a dead page; ids stay unique
 *  (b) economy: recruit / refresh charge exactly, refuse when 1 jade short; win and loss pay the right jade
 *  (c) merge: exactly three alike become one star up, their slots empty, ★3 is the cap
 *  (d) team numbers: row bonuses, 3-element and 2-yokai synergy, star and stage scaling of the foes
 *  (e) fight rules: damage, counter, crit, speed order, front target first, the dead stay out, stalemate by hp
 *  (g) starter pack: the card gives other numbers than it prints, gives without the tester unlock, or can be had twice
 *  (f) board taps: field, refuse a second copy of the same beast, take back; the coach's next step
 * Expected numbers are worked out by hand from the rule text, not read back from the game.
 * KNOWN lines are open product bugs: printed, not counted. When one is fixed it says so; move it to check() then.
 */
"use strict";
const { serve, sleep, withChrome, rootArg, FONTS } = require("./cdp.cjs");
const root = rootArg();
let fails = 0, known = 0;
const check = (cond, m) => { if (!cond) fails++; console.log((cond ? "ok   " : "FAIL ") + m); };
const eq = (got, want, m) => { const g = JSON.stringify(got), w = JSON.stringify(want); check(g === w, g === w ? m : `${m}: got ${g}, want ${w}`); };
const knownBug = (fixed, m) => { if (!fixed) known++; console.log((fixed ? "ok   FIXED, turn into check(): " : "KNOWN ") + m); };

const SAVE = "beastbrawl.save", OLD = "shoudou-save-v1";
const old = o => JSON.stringify({ v: 1, ...fields(o) }), save = o => JSON.stringify({ v: 1, data: fields(o) });
const fields = o => ({ jade: 60, stage: 1, wins: 0, uid: 1, fought: false, recruited: false, owned: [], formation: Array(9).fill(null), ...o });
const SNAP = "({jade:state.jade,stage:state.stage,wins:state.wins,owned:state.owned.map(o=>o.id+o.star),field:state.formation.map(u=>{const o=state.owned.find(x=>x.uid===u);return o?o.id:null})})";
const STARTER = { jade: 60, stage: 1, wins: 0, owned: ["kappa1", "neko1"], field: [null, "kappa", null, null, null, null, null, "neko", null] };

async function boot(c, url, raw, diff, key = SAVE) {
  await c.send("Page.navigate", { url: url + "favicon-16.png" }); await sleep(150); // same origin, no game: nothing saves over the seed
  await c.ev(`localStorage.clear();${raw == null ? "" : `localStorage.setItem('${key}',${JSON.stringify(raw)});`}${diff ? `localStorage.setItem('beastbrawl-diff-v1','${diff}');` : ""}1`);
  await c.send("Page.navigate", { url });
  for (let i = 0; i < 60; i++) { await sleep(100); if (await c.ev("location.pathname==='/'&&document.readyState==='complete'&&typeof state==='object'&&!!document.querySelector('#shop .tile')")) return; }
  throw new Error("the board never rendered");
}
// put a team on the board: [id, star, slot|null]
const team = (list, extra = "") => `(()=>{state.owned=[];state.formation=Array(9).fill(null);state.selected=null;state.uid=1;${JSON.stringify(list)}.forEach(([id,star,slot])=>{const uid=state.uid++;state.owned.push({uid,id,star});if(slot!=null)state.formation[slot]=uid;});${extra};render();})()`;

async function saves(c, url) {
  await boot(c, url, null);
  eq(await c.ev(SNAP), STARTER, "(a) no save: starter team, 60 jade");
  await boot(c, url, save({ jade: 321, stage: 7, wins: 6, uid: 50, owned: [{ uid: 40, id: "oni", star: 2 }, { uid: 41, id: "kirin", star: 3 }], formation: [41, null, null, null, null, null, null, null, 40] }));
  const full = { jade: 321, stage: 7, wins: 6, owned: ["oni2", "kirin3"], field: ["kirin", null, null, null, null, null, null, null, "oni"] };
  eq(await c.ev(SNAP), full, "(a) a save restores jade, stage, wins, stars and every slot");
  await c.ev("state.shop=['neko'];buy(0)");
  eq(await c.ev("new Set(state.owned.map(o=>o.uid)).size"), 3, "(a) a beast recruited after a restore gets its own id");
  await c.send("Page.reload"); await sleep(1200);
  eq(await c.ev(SNAP), { ...full, jade: 309, owned: ["oni2", "kirin3", "neko1"] }, "(a) the recruit and its price survive a reload");
  await boot(c, url, save({ uid: 1, owned: [{ uid: 9, id: "oni", star: 9 }, { uid: 10, id: "neko", star: "x" }], formation: [9, 77, null, null, null, null, null, null, null] }));
  eq(await c.ev(SNAP), { jade: 60, stage: 1, wins: 0, owned: ["oni3", "neko1"], field: ["oni", ...Array(8).fill(null)] }, "(a) stars clamp to 1-3 and a slot pointing at nobody is emptied");
  eq(await c.ev("state.shop=['neko'];buy(0);new Set(state.owned.map(o=>o.uid)).size"), 3, "(a) ids stay unique even when the saved id counter is too low");
  const bad = {
    "cut-off JSON": save({}).slice(0, 40), "null": "null", "negative jade": save({ jade: -1 }), "jade as text": save({ jade: "60" }),
    "stage 0": save({ stage: 0 }), "no wins": save({ wins: undefined }), "8 slots": save({ formation: Array(8).fill(null) }), "unknown beast": save({ owned: [{ uid: 1, id: "nobody", star: 1 }] }),
  };
  // the save of the old build, then a newer old key this build cannot read
  const seen = { jade: 88, stage: 3, wins: 2, uid: 5, owned: [{ uid: 4, id: "oni", star: 2 }], formation: [4, ...Array(8).fill(null)] }, moved = { jade: 88, stage: 3, wins: 2, owned: ["oni2"], field: ["oni", ...Array(8).fill(null)] };
  await boot(c, url, old(seen), null, OLD); eq(await c.ev(SNAP), moved, "(a) the save of the old build moves over");
  eq(await c.ev(`localStorage.getItem('${OLD}')`), old(seen), "(a) the old key is unchanged");
  await c.ev("state.jade=90;saveGame()"); await c.send("Page.reload"); await sleep(1200);
  eq(await c.ev(SNAP), { ...moved, jade: 90 }, "(a) a reload keeps the newer save, not the old one");
  await boot(c, url, JSON.stringify({ v: 2, jade: 999 }), null, OLD); await sleep(100);
  eq([await c.ev(SNAP), await c.ev(`localStorage.getItem('${OLD}').includes('999')&&/由頭開始/.test(document.getElementById('toast').textContent)`)], [STARTER, true], "(a) an old save this build cannot read: starter team, file kept, said out loud");
  await boot(c, url, save(seen)); await c.ev("saveGame();saveGame()"); await c.ev(`localStorage.setItem('${SAVE}','{broken');window.leaving=1`); await c.send("Page.reload"); await sleep(1200);
  eq([await c.ev(SNAP), await c.ev("/備份/.test(document.getElementById('toast').textContent)")], [moved, true], "(a) a damaged save comes back from its backup, said out loud");
  for (const [name, raw] of Object.entries(bad)) { await boot(c, url, raw); eq(await c.ev(SNAP), STARTER, `(a) damaged save (${name}): starter team, playable`); }
  await boot(c, url, null, "nightmare");
  eq(await c.ev("state.diff"), "norm", "(a) an unknown saved difficulty falls back to normal");
}

async function economy(c, url) {
  await boot(c, url, null);
  const buy = jade => c.ev(`${team([])};state.jade=${jade};state.shop=['tengu','oni'];buy(0);({jade:state.jade,owned:state.owned.map(o=>o.id+o.star),shop:state.shop})`);
  eq(await buy(17), { jade: 17, owned: [], shop: ["tengu", "oni"] }, "(b) 1 jade short: no recruit, nothing charged");
  eq(await buy(18), { jade: 0, owned: ["tengu1"], shop: ["oni"] }, "(b) exact price: recruited, charged 18, its card leaves the shop");
  const roll = jade => c.ev(`state.jade=${jade};state.shop=['oni'];document.getElementById('refreshBtn').click();[state.jade,state.shop.length]`);
  eq(await roll(4), [4, 1], "(b) refresh with 4 jade is refused");
  eq(await roll(5), [0, 4], "(b) refresh costs 5 and deals 4 cards");
  eq(await c.ev("[[1,'norm'],[5,'norm'],[9,'norm'],[2,'fierce'],[5,'hell']].map(([s,d])=>{state.stage=s;state.diff=d;return winReward()})"), [40, 80, 80, 63, 120], "(b) win jade by stage and difficulty, capped at stage 5");
  const fight = (list, set) => c.ev(`${team(list)};${set};startBattle();({win:lastBattle.sim.win,jade:state.jade,stage:state.stage,wins:state.wins,saved:JSON.parse(localStorage.getItem('${SAVE}')).data.jade})`);
  eq(await fight([["kirin", 3, 0], ["seiryu", 3, 1]], "state.diff='norm';state.jade=10;state.stage=1;state.wins=0"), { win: true, jade: 50, stage: 2, wins: 1, saved: 50 }, "(b) a win pays 40, moves one stage on, and is saved at once");
  eq(await fight([["neko", 1, 0]], "state.diff='hell';state.jade=10;state.stage=9;state.wins=4"), { win: false, jade: 18, stage: 9, wins: 4, saved: 18 }, "(b) a loss pays 8 and keeps the stage");
  eq(await c.ev(`${team([["neko", 1, null]])};state.jade=10;startBattle();[document.getElementById('fightBtn').disabled,state.jade]`), [true, 10], "(b) nobody fielded: FIGHT is off and pays nothing");
}

/** The starter pack (canon STARTER PACK STANDARD): printed = given, once, only with the tester unlock while payment is closed. */
async function pack(c, url) {
  await c.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
  const wallet = "[state.jade,state.rerolls,state.owned.map(o=>o.id+o.star).join(' ')]", btn = "document.querySelector('#dgsSheet #dawnPack button')", press = `${btn}.click()`;
  await boot(c, url, null); await sleep(1000);
  eq(await c.ev(`!!${btn}`), false, "(g) no card before the first fight and recruit");
  await boot(c, url, save({ fought: true, recruited: true, jade: 7, uid: 2, owned: [{ uid: 1, id: "oni", star: 1 }] })); await c.ev("document.getElementById('dgsGear').click()"); await sleep(1000);
  eq(await c.ev("[...document.querySelectorAll('#dawnPack li')].map(l=>l.textContent)"), ["玉×250", "陸吾 ★1×1", "免費刷新×10"], "(g) the card prints its three items");
  eq(await c.ev(`(()=>{const b=${btn}.getBoundingClientRect(),s=document.getElementById('dgsSheet');return [b.height>=44,s.scrollWidth<=s.clientWidth]})()`), [true, true], "(g) the card fits 320px with a 44px button");
  eq(await c.ev(`${press};[${wallet},/付款未開通/.test(document.querySelector('#dawnPack [role=status]').textContent)]`), [[7, 0, "oni1"], true], "(g) no unlock: nothing given, and the card says so");
  await c.ev("localStorage.setItem('dawn-tester-unlock','1')");
  eq(await c.ev(`${press};[${wallet},!!${btn}]`), [[257, 10, "oni1 luwu1"], false], "(g) unlocked: exactly the printed items, and the card is gone");
  eq(await c.ev("document.getElementById('refreshBtn').click();[state.jade,state.rerolls,document.getElementById('refreshBtn').textContent]"), [257, 9, "×9"], "(g) a free refresh costs no jade and counts down on the button");
  await c.send("Page.reload"); await sleep(2000);
  eq(await c.ev(`[${wallet},state.pack,!!${btn}]`), [[257, 9, "oni1 luwu1"], true, false], "(g) after a reload: kept, not for sale again");
  await boot(c, url, save({ fought: true, recruited: true })); await sleep(900);
  eq(await c.ev(`window.dawnTesterUnlocked=()=>true;Storage.prototype.setItem=()=>{throw new Error('full')};${press};[state.pack,state.rerolls,state.jade]`), [false, 0, 60], "(g) a pack that cannot be saved is not given");
}

async function merge(c, url) {
  await boot(c, url, null);
  const run = list => c.ev(`${team(list)};(()=>{const did=confirmMerge(state.owned[0]);return {did,owned:state.owned.map(o=>o.id+o.star).sort(),field:state.formation.filter(Boolean).length}})()`);
  eq(await run([["neko", 1, 0], ["neko", 1, 4], ["neko", 1, null], ["neko", 1, 8], ["oni", 1, 2]]), { did: true, owned: ["neko1", "neko2", "oni1"], field: 2 }, "(c) four alike: three merge, the fourth and the others keep their slots");
  eq(await c.ev("state.formation.every(u=>!u||state.owned.some(o=>o.uid===u))"), true, "(c) no slot points at a merged-away beast");
  eq(await run([["neko", 1, 0], ["neko", 1, 1]]), { did: false, owned: ["neko1", "neko1"], field: 2 }, "(c) two alike do not merge");
  eq(await run([["neko", 1, 0], ["neko", 1, 1], ["neko", 2, 2]]), { did: false, owned: ["neko1", "neko1", "neko2"], field: 3 }, "(c) different stars do not merge");
  eq(await c.ev(`${team([["neko", 3, 0], ["neko", 3, 1], ["neko", 3, 2]])};document.querySelector('#bench .chip').click();state.owned.map(o=>o.star)`), [3, 3, 3], "(c) ★3 is the cap");
  const says = await c.ev(`${team([["neko", 2, null], ["neko", 2, null], ["neko", 2, null]])};(()=>{const before=hpOf(scaled(def('neko'),2));confirmMerge(state.owned[0]);return {toast:document.getElementById('toast').textContent,real:hpOf(scaled(def('neko'),3))/before}})()`);
  knownBug(!says.toast.includes("×1.8"), `★2 → ★3 toast says ×1.8, the real step is ×${says.real.toFixed(2)} (★3 = ×3 of ★1)`);
}

async function numbers(c, url) {
  await boot(c, url, null);
  const stats = list => c.ev(`${team(list, "state.diff='norm';state.stage=1")};buildTeam(false).map(f=>[f.b.id,...f.stats.slice(0,3),f.max])`);
  eq(await stats([["genbu", 1, 1]]), [["genbu", 48, 110, 25, 950]], "(d) front row: defence +20%");
  eq(await stats([["genbu", 1, 4]]), [["genbu", 48, 92, 25, 950]], "(d) middle row: no bonus");
  eq(await stats([["genbu", 1, 7]]), [["genbu", 55, 92, 25, 950]], "(d) back row: attack +15%");
  eq(await stats([["kappa", 1, 3], ["neko", 1, 4]]), [["kappa", 42, 68, 46, 720], ["neko", 55, 35, 94, 480]], "(d) two yokai: speed +20%");
  eq(await stats([["genbu", 1, 3], ["houou", 1, 4], ["neko", 1, 5]]).then(r => r.map(x => [x[1], x[3]])), [[48, 25], [60, 68], [55, 78]], "(d) two elements and one yokai: no synergy");
  eq(await stats([["genbu", 1, 3], ["houou", 1, 4], ["luwu", 1, 5]]).then(r => r.map(x => x[1])), [63, 75, 81], "(d) three elements: attack +15 for everyone");
  eq(await c.ev("[1,2,3].map(s=>scaled(def('oni'),s)[3])"), [92, 166, 276], "(d) stars: ×1, ×1.8, ×3");
  const foe = (stage, diff) => c.ev(`state.stage=${stage};state.diff='${diff}';(()=>{const f=buildTeam(true)[0];return [f.b.id,f.star,f.stats[0],f.max]})()`);
  eq(await foe(5, "norm"), ["tamamo", 2, 130, 1080], "(d) stage 5 foes: plain ★2 numbers");
  eq(await foe(7, "norm"), ["tamamo", 2, 182, 1510], "(d) stage 7: same foes, +20% per stage past 5");
  eq([await foe(5, "fierce"), await c.ev("buildTeam(true)[0].stats[2]")], [["tamamo", 2, 169, 1460], 143], "(d) stage 5 fierce: attack ×1.3, hp ×1.35, speed ×1.1");
  eq(await foe(7, "fierce"), ["tamamo", 2, 270, 2330], "(d) stage 7 fierce: +30% per stage on top");
  eq(await foe(7, "hell"), ["tamamo", 2, 420, 3690], "(d) stage 7 hell: +45% per stage on top of ×1.7 / ×1.8");
}

async function rules(c, url) {
  await boot(c, url, null);
  await c.ev(`${team([])};window.F=(id,pos,enemy,hp)=>{const f=mkFighter(def(id),def(id).stats.slice(),1,pos,enemy);if(hp)f.hp=f.max=hp;return f};window.rnd=Math.random;
    window.sim=(my,foe,r)=>{if(r!=null)Math.random=()=>r;try{return simulate(my,foe)}finally{Math.random=rnd}};window.hit=(a,b,r)=>{const e=sim([F(a,0,false)],[F(b,0,true,1e6)],r).events.find(e=>!e.atk.enemy);return [e.dmg,e.counter,e.crit]};1`);
  eq(await c.ev("hit('kappa','oni',.5)"), [93, false, false], "(e) plain hit: attack × 100/(100+defence) × 4");
  eq(await c.ev("hit('kappa','neko',.5)"), [162, true, false], "(e) water beats fire: ×1.3");
  eq(await c.ev("hit('neko','kappa',.5)[1]"), false, "(e) the counter does not run backwards");
  eq(await c.ev("hit('kappa','oni',0)"), [134, false, true], "(e) crit ×1.6 (lowest roll ×0.9)");
  eq(await c.ev("['金木','木土','土水','水火','火金'].every(p=>COUNTER[p[0]]===p[1])&&Object.keys(COUNTER).length"), 5, "(e) the five-element cycle");
  eq(await c.ev("sim([F('genbu',0,false),F('neko',1,false)],[F('tengu',0,true)],.5).events.slice(0,3).map(e=>e.atk.b.id)"), ["tengu", "neko", "genbu"], "(e) fastest strikes first, across both sides");
  eq(await c.ev("sim([F('tengu',0,false)],[F('oni',2,true),F('neko',1,true)],.5).events[0].tgt.b.id"), "neko", "(e) the lowest slot is hit first");
  const odd = await c.ev(`(()=>{const ids=BEASTS.map(b=>b.id),pick=()=>ids[Math.floor(rnd()*ids.length)],bad=[];
    for(let n=0;n<300;n++){const my=Array.from({length:1+n%9},(_,i)=>F(pick(),i,false)),foe=Array.from({length:1+n%4},(_,i)=>F(pick(),i,true)),s=sim(my,foe),dead=new Set();
      for(const e of s.events){if(dead.has(e.atk)||dead.has(e.tgt))bad.push('dead beast in play');if(e.atk.enemy===e.tgt.enemy)bad.push('friendly fire');if(!(e.dmg>=1))bad.push('dmg '+e.dmg);if(e.ko)dead.add(e.tgt);}
      const up=t=>t.some(f=>f.alive);if(up(my)&&!up(foe)&&!s.win||!up(my)&&s.win)bad.push('wrong winner');if(!(s.duration>(s.events.at(-1)||{t:0}).t))bad.push('ends before the last hit');}
    return [...new Set(bad)]})()`);
  eq(odd, [], "(e) 300 random fights: the dead neither strike nor get hit, the side left standing wins");
  eq(await c.ev("[[2e9,1e9],[1e9,2e9]].map(([a,b])=>{const s=sim([F('oni',0,false,a)],[F('oni',0,true,b)],.5);return [s.events.length<=200,s.win]})"), [[true, true], [true, false]], "(e) an endless fight stops and the side with more hp wins");
}

async function board(c, url) {
  await boot(c, url, null);
  await c.ev(team([["neko", 1, null], ["oni", 1, null]]));
  const tapped = js => c.ev(`${js};state.formation.map(u=>{const o=state.owned.find(x=>x.uid===u);return o?o.id:'-'}).join(' ')`);
  const chip = i => `document.querySelectorAll('#bench .chip')[${i}].click()`, slot = i => `document.querySelectorAll('#grid .slot')[${i}].click()`;
  eq(await tapped(slot(0)), "- - - - - - - - -", "(f) a slot tap with nobody picked fields nobody");
  eq(await tapped(`${chip(0)};${slot(2)}`), "- - neko - - - - - -", "(f) pick, then slot: fielded there");
  eq(await tapped(`${chip(0)};${slot(5)}`), "- - neko - - - - - -", "(f) the same beast cannot stand in two slots");
  eq(await tapped(slot(2)), "- - - - - - - - -", "(f) tapping a fielded beast takes it back");
  const coach = (list, set) => c.ev(`${team(list)};${set};coachStep()`), two = [["neko", 1, 0], ["oni", 1, 1]];
  eq([await coach([["neko", 1, 0]], "state.fought=false;state.recruited=false"), await coach([["neko", 1, 0]], "state.selected=1"), await coach(two, "state.fought=false"), await coach(two, "state.fought=true;state.recruited=false"), await coach(two, "state.recruited=true"), await coach([["neko", 1, null], ["neko", 1, null], ["neko", 1, null]], "1")],
    ["pick", "slot", "fight", "recruit", "free", "merge"], "(f) the coach points at pick, slot, fight, recruit, free, merge in turn");
  // speed: the button keeps its state between fights, the replay should too
  await c.ev(`${team([["kirin", 3, 0]])};state.stage=1;state.diff='norm';startBattle()`);
  const len = () => c.ev("Math.round(parseFloat(getComputedStyle(document.querySelector('#myTeam .bar i')).animationDuration)*1000/lastBattle.sim.duration*100)");
  eq(await len(), 100, "(f) a fight replays at normal speed first");
  await c.ev("document.getElementById('speedBtn').click()"); eq(await len(), 45, "(f) the speed button shortens the replay to 45%");
  await c.ev("document.getElementById('closeBattle').click();startBattle()");
  const label = await c.ev("document.getElementById('speedBtn').innerText.trim()"), second = await len();
  knownBug(label !== "×2" || second === 45, `next fight: the button still says ${label} but the replay runs at ${second}% length`);
  // the FIGHT button keeps focus under the overlay
  await c.ev("document.getElementById('closeBattle').click();document.getElementById('fightBtn').focus();document.getElementById('fightBtn').click();if(isLocked())document.getElementById('lockBtn').click();1");
  const wins = await c.ev("state.wins");
  await c.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }); await c.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await sleep(150);
  const extra = await c.ev("state.wins") - wins;
  knownBug(extra === 0, `Enter during an unlocked fight presses FIGHT behind the overlay: ${extra} more win(s) paid`);
  // the shop is not in the save
  await boot(c, url, save({ jade: 0 })); await c.ev("state.shop=['oni'];saveGame()"); await c.send("Page.reload"); await sleep(1200);
  const shop = await c.ev("state.shop.length");
  knownBug(shop === 1, `a reload deals a fresh shop for free (${shop} cards with 0 jade; refresh costs 5)`);
}

(async () => {
  const srv = await serve(root), url = `http://127.0.0.1:${srv.address().port}/`;
  try {
    await withChrome(async c => {
      await c.send("Network.setBlockedURLs", { urls: FONTS });
      for (const part of [saves, economy, pack, merge, numbers, rules, board]) await part(c, url).catch(e => check(false, `${part.name}: ${e.message}`));
      check(!c.logs.length, `no page errors ${c.logs.join(" | ")}`);
    });
  } catch (e) { check(false, "harness: " + e.message); }
  srv.close();
  console.log(`\n${fails ? fails + " FAILED" : "game rules hold"}${known ? `, ${known} known bug(s) open` : ""}`);
  process.exit(fails ? 1 : 0);
})();
