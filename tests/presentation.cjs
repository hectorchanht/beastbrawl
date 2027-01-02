#!/usr/bin/env node
/* Beastbrawl presentation: what the player sees and hears matches the rules underneath. Exit 1 on any failure.
 *   node tests/presentation.cjs [--root <dir>]      --root judges another build (a full copy of the site with one thing broken must fail)
 * Local builds only: it rewrites the save. Fails if broken:
 *  (a) replay: at every hit, and at the end, a life bar, its number, the log and the result differ from the fight that was paid out;
 *  (b) sound: recruit, deploy and FIGHT start no sound, a tap leaves the audio asleep, or a browser without audio stops the game;
 *  (c) sheets: a card, beast, guide or foe sheet shows words of another language;
 *  (d) reduced motion: the board keeps moving, or the battle hides its result;
 *  (e) fonts: the board does not start when the Google Fonts request fails.
 *  (f) settlement: a number shown is not the one paid, it comes late at double speed or takes over 3 s, a tap does not finish it or pays
 *      again, a reload pays again, or a loss does not name the foe left and the element that beats it.
 * A KNOWN line is an open bug with a todo (see reporter() in cdp.cjs).
 */
"use strict";
const { serve, sleep, tapEl, withChrome, reporter, rootArg, FONTS } = require("./cdp.cjs");
const root = rootArg();
const { check, eq, knownBug, done } = reporter();
const HOLD_MS = 4000;
const READY = "!window.leaving&&typeof state==='object'&&document.querySelectorAll('#grid .slot').length===9";

async function until(c, expr, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) { try { if (await c.ev(expr)) return true; } catch (e) { /* page is changing */ } }
  return false;
}
async function load(c, url) {
  await c.ev("localStorage.clear();window.leaving=1");
  await c.send("Page.navigate", { url });
  if (!await until(c, `document.readyState==='complete'&&${READY}`, 15000)) throw new Error("page never became ready");
}

async function replay(c, url) {
  await load(c, url);
  // the numbers come from the hits themselves, not from the hp the replay was given
  const watch = team => c.ev(`(()=>{
    state.owned=[];state.formation=Array(9).fill(null);state.uid=1;state.stage=3;
    ${JSON.stringify(team)}.forEach(([id,star,slot])=>{const uid=state.uid++;state.owned.push({uid,id,star});state.formation[slot]=uid;});
    startBattle();
    const {my,foe,sim}=lastBattle,all=my.concat(foe),left=new Map(all.map(f=>[f,f.max])),bad=[];
    const anims=document.getElementById('battleOverlay').getAnimations({subtree:true}).filter(a=>a.effect.getComputedTiming().iterations!==Infinity);
    anims.forEach(a=>a.pause());
    const el=f=>document.getElementById('f-'+(f.enemy?'e':'m')+f.pos),bar=f=>{const i=el(f).querySelector('.bar i');return i.getBoundingClientRect().width/i.parentElement.clientWidth*100};
    const same=(f,when)=>{const want=Math.max(0,left.get(f)/f.max*100);if(Math.abs(bar(f)-want)>2)bad.push(when+' '+f.b.id+' bar '+bar(f).toFixed(1)+' want '+want.toFixed(1))};
    all.forEach(f=>same(f,'start'));
    sim.events.forEach((e,i)=>{left.set(e.tgt,left.get(e.tgt)-e.dmg);anims.forEach(a=>{a.currentTime=e.t});same(e.tgt,'hit '+i)});
    anims.forEach(a=>a.finish());
    all.forEach(f=>{same(f,'end');const n=el(f).querySelector('.mono').textContent,want=num(Math.max(0,left.get(f)));if(n!==want)bad.push('end '+f.b.id+' number '+n+' want '+want)});
    const foeDown=foe.every(f=>left.get(f)<=0),res=document.getElementById('battleResult'),log=[...document.querySelectorAll('#battleLog .logLine')].map(l=>l.getAttribute('aria-label'));
    const out={bad,foeDown,hits:sim.events.length>2,said:res.getAttribute('aria-label')===T(foeDown?'victory':'defeat'),seen:getComputedStyle(res).opacity,close:getComputedStyle(document.getElementById('closeBattle')).opacity,
      logged:sim.events.filter(e=>!log.some(l=>l.startsWith(e.atk.name+' → '+e.tgt.name+': '+e.dmg+' '))).length};
    document.getElementById('closeBattle').click();return out})()`);
  const want = foeDown => ({ bad: [], foeDown, hits: true, said: true, seen: "1", close: "1", logged: 0 });
  eq(await watch([["seiryu", 3, 0], ["kirin", 3, 4]]), want(true), "(a) a won fight: bars, numbers, log and result match the hits");
  eq(await watch([["neko", 1, 0], ["kappa", 1, 4]]), want(false), "(a) a lost fight: bars, numbers, log and result match the hits");
}

async function settle(c, url) {
  await load(c, url);
  const fight = (team, fast) => c.ev(`(()=>{document.getElementById('closeBattle').click();state.speed=1;
    state.owned=[];state.formation=Array(9).fill(null);state.uid=1;state.stage=3;
    ${JSON.stringify(team)}.forEach(([id,star,slot])=>{const uid=state.uid++;state.owned.push({uid,id,star});state.formation[slot]=uid;});
    const was=state.jade;startBattle();if(${!!fast})document.getElementById('speedBtn').click();
    const end=a=>{const t=a.effect.getComputedTiming();return t.iterations===Infinity?0:t.endTime},chips=[...document.querySelectorAll('.cerChip')];
    const scale=${fast ? 0.45 : 1},over=lastBattle.sim.duration*scale;
    return {paid:state.jade-was,shown:chips.map(x=>x.getAttribute('aria-label')),last:Math.max(...chips.flatMap(x=>x.getAnimations().map(end)))-over,log:document.querySelector('#battleLog .logLine:last-child').textContent}})()`);
  const WIN = [["seiryu", 3, 0], ["kirin", 3, 4]], LOSE = [["neko", 1, 0], ["kappa", 1, 4]];
  for (const [team, fast, n] of [[WIN, false, 3], [WIN, true, 3], [LOSE, false, 2], [LOSE, true, 2]]) {
    const r = await fight(team, fast), name = `${team === WIN ? "won" : "lost"}${fast ? " at double speed" : ""}`;
    check(r.shown.length === n && r.shown.at(-1).endsWith("+" + r.paid) && r.log.includes("+" + r.paid), `(f) ${name}: the last number is the jade paid (${r.paid}; ${r.shown.join(" | ")})`);
    check(r.last > 0 && r.last < 3000, `(f) ${name}: over ${Math.round(r.last)} ms after the fight`);
  }
  const why = await c.ev("(()=>{const f=lastBattle.foe.slice().sort((a,b)=>b.hp-a.hp)[0],by=Object.keys(COUNTER).find(k=>COUNTER[k]===f.el);return document.querySelector('.cerChip').getAttribute('aria-label').startsWith(elN(by)+' → '+f.name)&&f.hp>0})()");
  check(why, "(f) lost: names the foe still standing and the element that beats it");
  const shown = "[...document.querySelectorAll('.cerChip')].map(x=>getComputedStyle(x).opacity).join()", jade = await c.ev("state.jade");
  await tapEl(c, ".arena"); check(await c.ev(shown) !== "1,1", "(f) a tap during the fight does not end it");
  check(await until(c, "performance.now()>=settleAt", 20000), "(f) the fight ends");
  await tapEl(c, ".arena"); eq(await c.ev(shown), "1,1", "(f) a tap jumps to the final numbers");
  await tapEl(c, ".arena"); eq(await c.ev("state.jade"), jade, "(f) and pays nothing again");
  await c.ev("window.leaving=1"); await c.send("Page.reload"); await until(c, `document.readyState==='complete'&&${READY}`, 15000);
  eq(await c.ev("state.jade"), jade, "(f) nor does a reload");
}

async function sound(c, url) {
  await load(c, url);
  await c.ev("window.notes=0;(p=>{const s=p.start;p.start=function(){window.notes++;return s.apply(this,arguments)}})(AudioScheduledSourceNode.prototype);1");
  const notes = js => c.ev(`(()=>{const n=notes;${js};return notes-n})()`);
  check(await notes("state.shop=['neko'];buy(0)") > 0, "(b) recruiting plays a sound");
  check(await notes("document.querySelectorAll('#bench .chip')[2].click();document.querySelectorAll('#grid .slot')[0].click()") > 0 && await c.ev("state.formation[0]!==null"), "(b) deploying plays a sound");
  await c.ev("window.notes=0"); await tapEl(c, "#fightBtn");
  check(await c.ev("notes>0&&document.getElementById('battleOverlay').classList.contains('open')"), "(b) FIGHT plays a sound");
  check(await until(c, "AC&&AC.state==='running'", 3000), "(b) after a tap the audio is awake");
  eq(await c.ev("document.getElementById('closeBattle').click();AC=null;window.AudioContext=window.webkitAudioContext=undefined;state.jade=60;state.shop=['oni'];buy(0);[state.jade,state.owned.at(-1).id]"), [42, "oni"], "(b) no audio in the browser: recruiting still works");
}

async function sheets(c, url) {
  await load(c, url);
  const HAN = "\\p{Script=Han}", KANA = "[\\p{Script=Hiragana}\\p{Script=Katakana}]", HANGUL = "\\p{Script=Hangul}";
  const foreign = { zh: `${KANA}|${HANGUL}`, en: `${HAN}|${KANA}|${HANGUL}`, ja: `獸|${HANGUL}`, ko: `${HAN}|${KANA}` };
  // todo drift-untranslated-beast-sheet: stat axes, the two tribes ja/ko miss, and the empty English grade
  const todo = /^(?:[攻守速命術運]\d*|神獸|凶獸|\S+級)$/;
  const old = [];
  for (const [l, re] of Object.entries(foreign)) {
    const r = await c.ev(`(()=>{document.querySelector('#langs [data-lang="${l}"]').click();const re=new RegExp(${JSON.stringify(re)},'u'),hit=new Set();let read=0;
      const scan=id=>{const w=document.createTreeWalker(document.getElementById(id),NodeFilter.SHOW_TEXT);while(w.nextNode()){const t=w.currentNode.data.trim();if(!t)continue;read++;t.split(' · ').forEach(p=>{if(re.test(p))hit.add(p.trim())})}closePop(id)};
      openGuide();scan('sheet');for(let s=1;s<=5;s++){state.stage=s;openFoes();scan('sheet')}
      BEASTS.forEach(b=>{showDetail(b.id,2);scan('sheet');state.shop=[b.id];openCardPop(0);scan('cardPop')});return {read,hit:[...hit]}})()`);
    const fresh = r.hit.filter(t => !todo.test(t));
    check(r.read > 300 && !fresh.length, `(c) ${l}: guide, foes, 12 beasts and 12 cards show only that language, open todo aside (${r.read} texts) ${fresh.join(" | ")}`);
    old.push(...r.hit.filter(t => todo.test(t)).map(t => l + " " + t));
  }
  knownBug(!old.length, `Chinese left in the beast sheet and card: ${old.length} texts, e.g. ${["en", "ja", "ko"].map(l => old.find(t => t.startsWith(l) && !/\d/.test(t))).filter(Boolean).join(", ")} (drift-untranslated-beast-sheet)`);
}

async function calm(c, url) {
  await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await load(c, url);
  const moving = "document.getAnimations().filter(a=>a.playState==='running').map(a=>a.animationName||a.transitionProperty)";
  eq(await c.ev(`matchMedia('(prefers-reduced-motion:reduce)').matches&&${moving}`), [], "(d) reduced motion: nothing moves on the board");
  const seen = await c.ev(`(()=>{startBattle();const names=[...new Set([...document.querySelectorAll('.fighter,.fighter .face,.fxLayer .ptFx,.fxLayer .hitFx')].map(e=>getComputedStyle(e).animationName).filter(n=>n!=='none').map(n=>n.replace(/_.*/,'')))];
    document.getElementById('battleOverlay').getAnimations({subtree:true}).forEach(a=>{try{a.finish()}catch(e){}});return {names,result:getComputedStyle(document.getElementById('battleResult')).opacity,bars:document.querySelectorAll('.fighter .bar i').length}})()`);
  check(seen.result === "1" && seen.bars === 4, "(d) reduced motion: the battle still shows life bars and its result");
  knownBug(!seen.names.length, `reduced motion: the battle still plays ${seen.names.join(", ")} (drift-reduced-motion-battle)`);
  await c.send("Emulation.setEmulatedMedia", { features: [] });
}

async function fonts(c, url) {
  await c.send("Network.setBlockedURLs", { urls: [] });
  await c.send("Network.setCacheDisabled", { cacheDisabled: true });
  const held = [];
  c.on("Fetch.requestPaused", p => held.push(p.requestId));
  await c.send("Fetch.enable", { patterns: FONTS.map(urlPattern => ({ urlPattern })) });
  await c.ev("localStorage.clear();window.leaving=1");
  c.send("Page.navigate", { url }).catch(() => {});
  const early = await until(c, READY, HOLD_MS), asked = held.length;
  const drop = () => Promise.all(held.splice(0).map(requestId => c.send("Fetch.failRequest", { requestId, errorReason: "Failed" }).catch(() => {})));
  await drop(); c.on("Fetch.requestPaused", p => { held.push(p.requestId); drop(); });
  check(await until(c, READY, 10000), "(e) fonts fail to load: the board starts");
  knownBug(early, `a slow font stylesheet holds the board back: ${asked} request(s) held for ${HOLD_MS / 1000} s, no board until released (drift-fonts-block-start)`);
  await c.send("Fetch.disable");
}

(async () => {
  const srv = await serve(root), url = `http://127.0.0.1:${srv.address().port}/`;
  await withChrome(async c => {
    await c.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
    await c.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await c.send("Network.setBlockedURLs", { urls: FONTS });
    await c.send("Page.navigate", { url }); await sleep(500);
    for (const part of [replay, settle, sound, sheets, calm, fonts]) await part(c, url).catch(e => check(false, `${part.name}: ${e.message}`));
    check(!c.logs.length, `no page errors ${c.logs.join(" | ")}`);
  }).catch(e => check(false, "harness: " + e.message));
  srv.close();
  done("presentation holds");
})();
