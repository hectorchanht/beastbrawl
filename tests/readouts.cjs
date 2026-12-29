#!/usr/bin/env node
/* Beastbrawl readouts: the numbers, hints and words on screen are the ones the rules use. Exit 1 on any failure.
 *   node tests/readouts.cjs [--root <dir>]      --root judges another build (a full copy of the site with one thing broken must fail)
 * The rules themselves are pinned in game-logic.cjs, the replay in presentation.cjs. Local builds only: it rewrites the save. Fails if broken:
 *  (a) data: a beast, a stage's foe or a translation is missing (a missing key falls back to Chinese without an error);
 *  (b) board: jade, stage, wins, beast hp, foe numbers or the two bonus lamps differ from the fight that follows;
 *  (c) result: the reward shown is not the reward paid, or a loss shows a win;
 *  (d) refusals: a press that does nothing does not say why;
 *  (e) coach: the glow is not on the next step, or comes back after the first recruit;
 *  (f) replay: the speed button pays again or leaves the screen locked, or a closed fight unlocks the next one;
 *  (g) shop: a beast can never be dealt.
 * A KNOWN line is an open bug with a todo (see reporter() in cdp.cjs).
 */
"use strict";
const path = require("path");
const { serve, sleep, withChrome, reporter } = require("./cdp.cjs");
const args = process.argv.slice(2), root = args.includes("--root") ? path.resolve(args[args.indexOf("--root") + 1]) : undefined;
const { check, eq, knownBug, done } = reporter();

async function load(c, url, keep) {
  await c.ev(`${keep ? "" : "localStorage.clear();"}window.leaving=1`);
  await c.send("Page.navigate", { url });
  for (let i = 0; i < 150; i++) { await sleep(100); try { if (await c.ev("!window.leaving&&document.readyState==='complete'&&typeof state==='object'&&document.querySelectorAll('#grid .slot').length===9")) return; } catch (e) { /* page is changing */ } }
  throw new Error("page never became ready");
}
// put a team on the board: [id, star, slot|null]
const team = (list, set = "") => `(()=>{state.owned=[];state.formation=Array(9).fill(null);state.selected=null;state.uid=1;${JSON.stringify(list)}.forEach(([id,star,slot])=>{const uid=state.uid++;state.owned.push({uid,id,star});if(slot!=null)state.formation[slot]=uid});${set};render()})()`;
const said = "(()=>{const t=document.getElementById('toast');return [t.classList.contains('on'),t.classList.contains('no'),t.querySelector('.sr').textContent]})()";

async function data(c, url) {
  await load(c, url);
  eq(await c.ev(`(()=>{const bad=[],els=Object.keys(COUNTER);if(new Set(BEASTS.map(b=>b.id)).size!==12)bad.push('not 12 beasts');
    BEASTS.forEach(b=>{['name','en','ja','ko','one','oneEn','oneJa','oneKo','kanji'].forEach(k=>{if(!b[k])bad.push(b.id+' has no '+k)});
      if(!els.includes(b.el))bad.push(b.id+' element');if(!RARK[b.rar])bad.push(b.id+' rarity');if(!(b.cost>0))bad.push(b.id+' cost');if(!FXMAP[b.id]||!FXMOTION[FXMAP[b.id]])bad.push(b.id+' effect');
      if(b.stats.length!==6||b.stats.some(v=>!(v>=1&&v<=99)))bad.push(b.id+' stats')});return bad})()`), [], "(a) 12 beasts, each with a name and line in 4 languages, element, rarity, price, effect and six stats");
  eq(await c.ev("STAGEFOES.map(s=>s.map(([id,star])=>def(id)?id+star:'missing '+id).join(' '))"),
    ["kappa1 neko1", "kappa1 neko1 tengu1", "oni1 tengu1 luwu1", "qiongqi1 genbu1 neko2 kappa1", "tamamo2 houou1 seiryu1 oni2"], "(a) the foes of the five stages");
  // an empty English grade and the tribes ja / ko lack are the open todo drift-untranslated-beast-sheet, held by presentation.cjs
  eq(await c.ev(`(()=>{const bad=[],holes=s=>(s.match(/\\{\\w\\}/g)||[]).sort().join();
    for(const l of ['en','ja','ko'])for(const [k,zh] of Object.entries(L.zh)){const v=L[l][k];if(k==='grade'||k==='tribes')continue;
      if(!v){bad.push(l+'.'+k);continue}
      if(typeof zh==='object')Object.keys(zh).forEach(i=>{if(!v[i])bad.push(l+'.'+k+'.'+i)});else if(holes(zh)!==holes(v))bad.push(l+'.'+k+' lost a number')}
    return bad})()`), [], "(a) en, ja and ko have every text, with the same {numbers} in it");
  const top = await c.ev("(()=>{const best=i=>BEASTS.slice().sort((a,b)=>b.stats[i]-a.stats[i])[0].id;return [best(2),best(3),best(1)]})()");
  knownBug(top[0] === "neko" && top[1] === "oni", `the lines call neko the fastest and oni the toughest; the stats say ${top[0]} is fastest and ${top[1]} has the most hp (coverage-beast-lines-vs-stats)`);
}

async function boards(c, url) {
  await load(c, url);
  const top = "['jadeRes','stageRes','winRes'].map(i=>document.getElementById(i).textContent.trim())";
  eq(await c.ev(`state.jade=9999;state.stage=5;state.wins=4;render();${top}`), ["9999", "5/5", "4"], "(b) jade, stage and wins as they are");
  eq(await c.ev(`state.jade=12345;state.stage=8;state.wins=123456;render();${top}`), ["12.3k", "5/5+3", "123k"], "(b) big numbers shorten, stages past the fifth count on");
  eq(await c.ev("document.getElementById('jadeRes').getAttribute('aria-label')"), "玉 12345", "(b) a screen reader gets the exact jade");
  const foes = await c.ev(`(()=>{const bad=[];for(const d of DIFF_ORDER)for(const s of [1,2,3,4,5,7]){state.diff=d;state.stage=s;render();const real=buildTeam(true);
    const seen=[...document.querySelectorAll('#enemyStage .foeUnit')].map(u=>[...u.querySelectorAll('.pill')].map(p=>p.textContent.trim()).join('/')),want=real.map(f=>num(f.max)+'/'+num(f.stats[0]));
    if(seen.join()!==want.join())bad.push(d+' '+s+': '+seen+' want '+want);
    openFoes();const text=[...document.querySelectorAll('#sheetBox li')].map(l=>l.textContent);closePop('sheet');
    real.forEach((f,i)=>{if(!(text[i]||'').includes('命 '+f.max+' · 攻 '+f.stats[0]+' · 守 '+f.stats[1]+' · 速 '+f.stats[2]))bad.push('sheet '+d+' '+s+' '+f.b.id)})}
    return bad})()`);
  eq(foes, [], "(b) foe numbers on the board and in the sheet are the ones they fight with, 6 stages x 3 difficulties");
  eq(await c.ev(`${team([["oni", 2, 0], ["genbu", 3, 4]], "state.diff='norm';state.stage=1")};[0,4].map(i=>document.querySelectorAll('#grid .slot')[i].querySelector('.n').textContent.trim())`), ["1660", "2850"], "(b) a fielded beast shows its hp at its star");
  const lamps = list => c.ev(`${team(list)};[...document.querySelectorAll('#synBar .syn')].map(e=>e.classList.contains('on')).concat(simulate(buildTeam(false),buildTeam(true)).logs.filter(l=>[T('synFiveLog'),T('synYaoLog')].includes(l.say)).length)`);
  eq(await lamps([["tengu", 1, 0], ["kirin", 1, 1], ["seiryu", 1, 2]]), [false, false, 0], "(b) three beasts of one element light no lamp");
  eq(await lamps([["genbu", 1, 0], ["houou", 1, 1], ["luwu", 1, 2]]), [true, false, 1], "(b) three elements light the element lamp, and the fight log says so");
  eq(await lamps([["kappa", 1, 0], ["neko", 1, 1]]), [false, true, 1], "(b) two yokai light the yokai lamp, and the fight log says so");
  eq(await lamps([["genbu", 1, 0], ["houou", 1, 1], ["luwu", 1, null]]), [false, false, 0], "(b) a beast on the bench does not count");
}

async function result(c, url) {
  await load(c, url);
  const strong = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ["seiryu", 3, i]);
  const fight = (list, set) => c.ev(`(()=>{${team(list, set)};const before=state.jade;startBattle();
    const out={paid:state.jade-before,chips:[...document.querySelectorAll('#ceremony .cerChip')].map(e=>e.textContent.trim()),words:document.querySelector('#ceremony .gold').getAttribute('aria-label'),log:document.querySelector('#battleLog').lastElementChild.textContent.trim()};
    document.getElementById('closeBattle').click();return out})()`);
  eq(await fight(strong, "state.diff='norm';state.stage=1"), { paid: 40, chips: ["1/5", "+1", "+40"], words: "玉 +40", log: "+40" }, "(c) stage 1 won: stage cleared, one win, 40 jade shown and paid");
  eq(await fight(strong, "state.diff='norm';state.stage=7"), { paid: 80, chips: ["5/5", "+1", "+80"], words: "玉 +80", log: "+80" }, "(c) a stage past the fifth: 5/5, 80 jade shown and paid");
  eq(await fight(strong, "state.diff='hell';state.stage=2"), { paid: 75, chips: ["2/5", "+1", "+75"], words: "玉 +75", log: "+75" }, "(c) hell: the higher reward is shown and paid");
  eq(await fight([["neko", 1, 0]], "state.diff='hell';state.stage=9"), { paid: 8, chips: ["+8"], words: "玉 +8", log: "+8" }, "(c) lost: only the 8 jade, no cleared stage and no win");
}

async function refusals(c, url) {
  await load(c, url);
  const tries = (set, act) => c.ev(`document.getElementById('toast').className='toast';${set};${act};${said}`);
  eq(await tries("state.jade=10;state.stage=1;state.diff='norm';state.shop=['kappa'];render()", "buy(0)"), [true, true, "玉唔夠 — 贏一場就有 +40 玉"], "(d) too little jade for a recruit: says what a win pays");
  eq(await tries("state.jade=4;render()", "document.getElementById('refreshBtn').click()"), [true, true, "換一批要 5 玉，玉唔夠"], "(d) too little jade for a reroll");
  eq(await tries(team([["neko", 1, null]]), "document.querySelector('#grid .slot').click()"), [true, true, "先點獸欄揀一隻獸"], "(d) a slot with no beast picked");
  eq(await tries(team([["neko", 1, 2]], "state.selected=1"), "document.querySelector('#grid .slot').click()"), [true, true, "呢隻已經上咗陣"], "(d) a beast that is already out");
  eq(await tries("state.jade=60;state.shop=['kappa'];render()", "buy(0)"), [true, false, "招募咗 河童！去獸欄點佢上陣"], "(d) a recruit that works is not shown as a refusal");
}

async function coach(c, url) {
  await load(c, url);
  const glow = "[...new Set([...document.querySelectorAll('.coachGlow')].map(e=>e.id||e.className.split(' ')[0]))].join()", says = "document.getElementById('coach').textContent";
  const step = (list, set) => c.ev(`${team(list, set)};[${glow},Object.keys(L.zh).find(k=>/^coach/.test(k)&&L.zh[k]===${says})]`);
  eq([await step([["neko", 1, 0]], "state.fought=state.recruited=false"), await step([["neko", 1, 0], ["oni", 1, null]], "state.selected=2"), await step([["neko", 1, 0], ["oni", 1, 1]], ""), await step([["neko", 1, 0], ["oni", 1, 1]], "state.fought=true"), await step([["neko", 1, 0], ["neko", 1, 1], ["neko", 1, 2]], "")],
    [["chip", "coachPick"], ["slot", "coachSlot"], ["fightBtn", "coachFight"], ["tile", "coachRecruit"], ["chip", "coachMerge"]], "(e) glow and words point at the same next press");
  eq(await c.ev(`${team([["neko", 1, 0]], "state.fought=false;state.jade=60;state.shop=['oni','oni']")};buy(0);${glow}`), "", "(e) after the first recruit nothing glows");
  await load(c, url, true);
  eq(await c.ev(`${team([["neko", 1, 0]], "state.fought=false")};${glow}`), "", "(e) nor after a reload");
}

async function replay(c, url) {
  await load(c, url);
  if (!await c.ev("!!LOCK")) return check(false, "(f) harness: the shared focus lock did not load");
  const short = await c.ev(`${team([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ["seiryu", 3, i]), "state.diff='norm';state.stage=1")};startBattle();lastBattle.sim.duration`);
  await c.ev("document.getElementById('closeBattle').click()");
  eq(await c.ev("isLocked()"), false, "(f) closing a fight early unlocks the screen");
  const long = await c.ev(`${team([0, 1, 2, 3, 4, 5].map(i => ["genbu", 2, i]), "state.diff='norm';state.stage=5")};startBattle();window.t0=performance.now();window.jade=state.jade;lastBattle.sim.duration`);
  if (long * 0.45 < short + 700) return check(false, `(f) harness: the second fight is too short to tell (${short} ms, then ${long} ms)`);
  await sleep(short + 400);
  eq(await c.ev("isLocked()"), true, `(f) the closed fight's timer does not unlock the next fight (${short} ms, then ${long} ms)`);
  await c.ev("document.getElementById('speedBtn').click();window.t0=performance.now()");
  const waited = await c.ev(`new Promise(r=>{const i=setInterval(()=>{const t=performance.now()-t0;if(!isLocked()||t>${long}){clearInterval(i);r(isLocked()?-1:t)}},25)})`).catch(() => -1);
  check(waited >= long * 0.45 && waited < long * 0.45 + 900, `(f) at double speed the screen unlocks when the faster replay ends (after ${Math.round(waited)} ms, replay ${Math.round(long * 0.45)} ms)`);
  eq(await c.ev("[state.jade-jade,document.getElementById('speedBtn').click(),state.jade-jade][2]"), 0, "(f) replaying at another speed pays nothing more");
}

async function shop(c, url) {
  await load(c, url);
  eq(await c.ev(`(()=>{const rnd=Math.random,seen=new Set();try{let n=0;Math.random=()=>(n++%12+.5)/12;for(let i=0;i<3;i++){rollShop();state.shop.forEach(id=>seen.add(id))}
    Math.random=()=>1-2**-53;rollShop();return [seen.size,state.shop.length,state.shop.every(def)]}finally{Math.random=rnd}})()`), [12, 4, true], "(g) all 12 beasts can be dealt, and the highest roll is still a beast");
}

(async () => {
  const srv = await serve(root), url = `http://127.0.0.1:${srv.address().port}/`;
  await withChrome(async c => {
    await c.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
    await c.send("Network.setBlockedURLs", { urls: ["*fonts.googleapis.com*", "*fonts.gstatic.com*"] });
    await c.send("Page.navigate", { url }); await sleep(500);
    for (const part of [data, boards, result, refusals, coach, replay, shop]) await part(c, url).catch(e => check(false, `${part.name}: ${e.message}`));
    check(!c.logs.length, `no page errors ${c.logs.join(" | ")}`);
  }).catch(e => check(false, "harness: " + e.message));
  srv.close();
  done("readouts hold");
})();
