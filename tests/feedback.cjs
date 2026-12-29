#!/usr/bin/env node
/* Beastbrawl feedback: what the game tells the player is true, and what the player sets up is kept. Exit 1 on any failure.
 *   node tests/feedback.cjs [--root <dir>]      --root judges another build (a full copy with one thing broken must fail)
 * Local builds only: it rewrites the save. Fails if broken:
 *  (a) coach: the glow is not on the control the next step needs, or comes back after the first recruit;
 *  (b) reward: the jade, win and stage shown after a fight differ from what was paid;
 *  (c) refusals: a press that cannot work is silent, gives the wrong numbers, or charges;
 *  (d) save: a deploy, take-back, refresh or recruit is lost on a reload without a fight in between;
 *  (e) shop: a beast can never be dealt, or a sold-out shop cannot be refilled.
 * A KNOWN line is an open bug with a todo (see reporter() in cdp.cjs).
 */
"use strict";
const path = require("path");
const { serve, sleep, withChrome, reporter } = require("./cdp.cjs");
const args = process.argv.slice(2), root = args.includes("--root") ? path.resolve(args[args.indexOf("--root") + 1]) : undefined;
const { check, eq, knownBug, done } = reporter();
const press = (sel, i = 0) => `document.querySelectorAll(${JSON.stringify(sel)})[${i}].click()`;
const TOAST = "(()=>{const t=document.getElementById('toast');return [t.classList.contains('on'),t.classList.contains('no')]})()";

async function load(c, url, keep) {
  await c.ev(`${keep ? "" : "localStorage.clear();"}window.leaving=1`);
  await c.send("Page.navigate", { url });
  for (let i = 0; i < 150; i++) { await sleep(100); try { if (await c.ev("!window.leaving&&document.readyState==='complete'&&document.querySelectorAll('#grid .slot').length===9")) return; } catch (e) { /* page is changing */ } }
  throw new Error("page never became ready");
}

async function coach(c, url) {
  await load(c, url);
  // one letter per glowing control: b0 = first bench beast, s0 = first slot, t0 = first card, F = FIGHT
  const glow = js => c.ev(`(()=>{${js};const on=(sel,k)=>[...document.querySelectorAll(sel)].flatMap((e,i)=>e.classList.contains('coachGlow')?[k+i]:[]);
    return [...on('#bench .chip','b'),...on('#grid .slot','s'),...on('#shop .tile','t'),...on('#fightBtn','F')].join(' ')})()`);
  eq(await glow("1"), "F0", "(a) new player, two beasts fielded: FIGHT glows and nothing else");
  eq(await glow(press("#grid .slot", 1)), "b0 b1", "(a) one beast fielded: the bench glows");
  eq(await glow(press("#bench .chip", 0)), "s0 s1 s2 s3 s4 s5 s6 s8", "(a) a beast is picked: the empty slots glow, the filled one does not");
  eq(await glow(press("#grid .slot", 1)), "F0", "(a) it is placed: FIGHT glows again");
  eq(await glow(press("#fightBtn") + ";" + press("#closeBattle")), "t0 t1 t2 t3", "(a) after the first fight: the four cards glow");
  eq(await glow("state.jade=100;state.shop=['kappa','kappa'];buy(0);buy(0)"), "", "(a) after the first recruit the glow is gone, even with a merge open");
  await load(c, url, true);
  eq(await glow("1"), "", "(a) and stays gone after a reload");
}

async function reward(c, url) {
  await load(c, url);
  const fight = (id, star, set, close = true) => c.ev(`(()=>{state.owned=[{uid:1,id:'${id}',star:${star}},{uid:2,id:'${id}',star:${star}}];state.uid=3;state.formation=[1,2,null,null,null,null,null,null,null];${set};
    const was=[state.jade,state.wins];startBattle();
    const chips=[...document.querySelectorAll('#ceremony .cerChip')],last=[...document.querySelectorAll('#battleLog .logLine')].at(-1),paid=state.jade-was[0];
    const r={won:state.wins-was[1],paid,chips:chips.map(e=>e.innerText.trim()),log:last.innerText.trim(),said:last.getAttribute('aria-label').includes(String(paid)),after:chips.every(e=>parseFloat(getComputedStyle(e).animationDelay)*1000>=lastBattle.sim.duration)};
    ${close ? press("#closeBattle") : ""};return r})()`);
  eq(await fight("kirin", 3, "state.diff='norm';state.stage=1"), { won: 1, paid: 40, chips: ["1/5", "+1", "+40"], log: "+40", said: true, after: true }, "(b) a win shows the cleared stage, +1 win and the 40 jade paid, once the replay ends");
  eq(await fight("kirin", 3, "state.diff='hell';state.stage=3"), { won: 1, paid: 90, chips: ["3/5", "+1", "+90"], log: "+90", said: true, after: true }, "(b) a hell win shows the raised reward");
  eq(await fight("neko", 1, "state.diff='hell';state.stage=9"), { won: 0, paid: 8, chips: ["+8"], log: "+8", said: true, after: true }, "(b) a loss shows the 8 jade and no win or stage");
  await fight("kirin", 3, "state.diff='norm';state.stage=1", false);
  const fast = await c.ev(`(()=>{${press("#speedBtn")};const ms=e=>parseFloat(getComputedStyle(e).animationDelay)*1000,last=[...document.querySelectorAll('#battleLog .logLine')].at(-1);
    return {line:last.innerText.trim(),result:Math.round(ms(document.getElementById('battleResult'))),chip:Math.round(ms(document.querySelector('#ceremony .cerChip')))}})()`);
  knownBug(fast.line === "+40" && fast.chip <= fast.result + 100,
    `the speed button drops the reward line from the log (last line: "${fast.line.replace(/\s+/g, " ")}") and leaves the reward chips at normal speed: result at ${fast.result} ms, first chip at ${fast.chip} ms (coverage-speed-drops-reward)`);
}

async function refusals(c, url) {
  await load(c, url);
  const tried = js => c.ev(`(()=>{document.getElementById('toast').className='toast';const was=JSON.stringify([state.jade,state.owned,state.formation,state.shop]);${js};
    return {toast:${TOAST},text:document.querySelector('#toast').innerText.replace(/\\s+/g,' ').trim(),same:JSON.stringify([state.jade,state.owned,state.formation,state.shop])===was,jade:state.jade}})()`);
  const no = await tried("state.jade=17;state.stage=1;state.shop=['tengu'];buy(0)");
  check(no.toast.join() === "true,true" && /17\/18/.test(no.text) && /\+40/.test(no.text) && no.jade === 17, `(c) a recruit 1 jade short says 17/18 and what a win pays, and charges nothing (${no.text})`);
  const re = await tried(`state.jade=4;render();${press("#refreshBtn")}`);
  check(re.toast.join() === "true,true" && /4\/5/.test(re.text) && re.jade === 4, `(c) a refresh 1 jade short says 4/5 and charges nothing (${re.text})`);
  eq(await tried(press("#grid .slot", 0)).then(r => [r.toast, r.same]), [[true, true], true], "(c) a slot tap with nobody picked answers and changes nothing");
  eq(await tried(press("#bench .chip", 0) + ";" + press("#grid .slot", 0)).then(r => [r.toast, r.same]), [[true, true], true], "(c) placing a beast that is already on the board answers and changes nothing");
  eq(await tried("state.jade=60;state.shop=['oni'];buy(0)").then(r => r.toast), [true, false], "(c) a recruit that works is not shown as a refusal");
}

async function kept(c, url) {
  const now = "[state.jade,state.owned.map(o=>o.id).join(' '),state.formation.map(u=>{const o=state.owned.find(x=>x.uid===u);return o?o.id:'-'}).join(' ')]";
  await load(c, url);
  await c.ev(press("#grid .slot", 1)); await load(c, url, true);
  eq(await c.ev(now), [60, "kappa neko", "- - - - - - - neko -"], "(d) taking a beast back survives a reload");
  await c.ev(press("#bench .chip", 0) + ";" + press("#grid .slot", 4)); await load(c, url, true);
  eq(await c.ev(now), [60, "kappa neko", "- - - - kappa - - neko -"], "(d) a deploy survives a reload");
  await c.ev(press("#refreshBtn")); await load(c, url, true);
  eq(await c.ev("state.jade"), 55, "(d) a paid refresh stays paid after a reload");
  await c.ev("state.shop=['oni'];buy(0)"); await load(c, url, true);
  eq(await c.ev(now), [37, "kappa neko oni", "- - - - kappa - - neko -"], "(d) a recruit and its price survive a reload");
}

async function shop(c, url) {
  await load(c, url);
  eq(await c.ev(`(()=>{const r=Math.random,seen=new Set();try{for(let i=0;i<BEASTS.length;i++){Math.random=()=>(i+.5)/BEASTS.length;rollShop();state.shop.forEach(id=>seen.add(id))}Math.random=()=>1-Number.EPSILON;rollShop();if(!state.shop.every(def))seen.add('nobody')}finally{Math.random=r}return [seen.size,BEASTS.length]})()`), [12, 12], "(e) each of the 12 beasts can be dealt, and the highest roll is still a beast");
  eq(await c.ev(`(()=>{state.jade=500;rollShop();render();for(let i=0;i<4;i++){${press("#shop .tile")};${press("#popBuy")}}const empty=document.querySelectorAll('#shop .tile').length;${press("#refreshBtn")};return [empty,state.owned.length,document.querySelectorAll('#shop .tile').length]})()`), [0, 6, 4], "(e) all four cards can be bought, and a refresh fills the shop again");
}

(async () => {
  const srv = await serve(root), url = `http://127.0.0.1:${srv.address().port}/`;
  await withChrome(async c => {
    await c.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
    await c.send("Network.setBlockedURLs", { urls: ["*fonts.googleapis.com*", "*fonts.gstatic.com*"] });
    await c.send("Page.navigate", { url }); await sleep(500);
    for (const part of [coach, reward, refusals, kept, shop]) await part(c, url).catch(e => check(false, `${part.name}: ${e.message}`));
    check(!c.logs.length, `no page errors ${c.logs.join(" | ")}`);
  }).catch(e => check(false, "harness: " + e.message));
  srv.close();
  done("feedback holds");
})();
