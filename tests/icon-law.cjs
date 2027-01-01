#!/usr/bin/env node
/* Beastbrawl icon law (canon conv-1771, design lint T33-T35). Exit 1 on any failure.
 *   node tests/icon-law.cjs [url] [--root <dir>] [--shots <dir>]
 * Default: this folder, served locally. --root judges another build (the pre-law one must fail).
 * Fails if broken, at 320x640 (narrowest phone), in zh / en / ja / ko:
 *  (a) a default surface (formation board + shop, toast, battle, result) paints a letter of any script: only glyphs, numbers and signs;
 *  (b) a visible control has no words in aria-label (the words moved, they did not vanish);
 *  (c) a control or number is cut by the screen or its panel, or a tap target is under 44px;
 *  (d) the currency is not the shared jade ring everywhere, or two rarities share one frame;
 *  (e) a detail view no longer opens or no longer explains: guide, next foes, recruit card, long-pressed beast;
 *  (f) with the shared glyph lib blocked the board goes blank instead of falling back to words.
 */
"use strict";
const fs = require("fs"), path = require("path");
const { serve, tap, tapEl, sleep, withChrome, pastFirstFight } = require("./cdp.cjs");
const args = process.argv.slice(2), opt = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const shotDir = opt("--shots");
let url = args.find(a => /^https?:/.test(a)), fails = 0;
const check = (cond, m) => { if (!cond) fails++; console.log((cond ? "ok   " : "FAIL ") + m); };

// page side: what a player can read, and what is cut
const LOOK = `(() => {
  const W = innerWidth, H = innerHeight, letters = [], mute = [], cut = [], small = [];
  const battle = document.getElementById('battleOverlay').classList.contains('open'), root = battle ? document.getElementById('battleOverlay') : document.body;
  const shown = el => { for (let p = el; p && p.nodeType === 1; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < .05 || p.classList.contains('sr')) return false; } const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const lettersIn = t => (t || '').replace(/\\d[\\d.,]*k(?![A-Za-z])/g, '').replace(/[^\\p{L}]/gu, '');
  const roots = battle ? [root, document.getElementById('toast')] : [root];
  for (const top of roots) for (const el of [top, ...top.querySelectorAll('*')]) {
    if (/^(SCRIPT|STYLE)$/i.test(el.tagName) || !shown(el)) continue;
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('') + ['::before', '::after'].map(p => getComputedStyle(el, p).content).filter(c => /^"/.test(c)).join('');
    if (lettersIn(own)) letters.push(el.tagName + '.' + (el.className.baseVal ?? el.className) + ' ' + own.trim().slice(0, 20));
    const r = el.getBoundingClientRect(), btn = el.tagName === 'BUTTON';
    if (btn && !lettersIn(el.getAttribute('aria-label') || el.title)) mute.push(el.id || el.className);
    if (!battle && btn && !el.closest('.bench') && Math.min(r.width, r.height) < 43.5) small.push((el.id || el.className) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    if ((btn || el.classList.contains('n') || el.classList.contains('face') || /^(syn|synInfo|foeUnit|res)\\b/.test(typeof el.className === 'string' ? el.className : '')) && !el.closest('.bench,.log,.fxLayer')) {
      const box = el.closest('.fighter') || el.closest('.foeUnit') || el.closest('.slot') || el.closest('.stageBox') || el.closest('.tile');
      const b = box && box !== el ? box.getBoundingClientRect() : { left: 0, top: 0, right: W, bottom: H };
      if (r.left < b.left - 3 || r.right > b.right + 3 || r.top < b.top - 3 || r.bottom > b.bottom + 3) cut.push((el.id || el.className) + ' ' + [r.left - b.left, r.top - b.top, b.right - r.right, b.bottom - r.bottom].map(Math.round));
    }
  }
  return { letters: [...new Set(letters)], mute, cut: [...new Set(cut)], small, glyphs: [...root.querySelectorAll('svg[data-glyph]')].filter(shown).length };
})()`;

async function open(c, base, lang, seed) {
  await c.send("Page.navigate", { url: base });
  await ready(c);
  await c.ev(`localStorage.clear();localStorage.setItem('sd_lang',${JSON.stringify(lang)});${seed ? `localStorage.setItem('beastbrawl-diff-v1','hell');` : ""}true`);
  await c.send("Page.navigate", { url: base });
  await ready(c);
  await pastFirstFight(c);
  if (seed) await c.ev(`(()=>{${seed};render();return true})()`);
}
async function ready(c) {
  for (let i = 0; i < 100; i++) { await sleep(100); try { if (await c.ev("document.readyState==='complete'&&typeof render==='function'&&!!document.querySelector('#grid .slot')&&!!document.querySelector('#lockBtn')")) return; } catch (e) {} }
  throw new Error("page never became ready");
}
async function judge(c, tag, minGlyphs) {
  await sleep(250);
  const p = await c.ev(LOOK);
  check(!p.letters.length, `${tag}: icon + number only ${p.letters.length ? JSON.stringify(p.letters.slice(0, 8)) + " x" + p.letters.length : ""}`);
  check(!p.mute.length, `${tag}: every control keeps its words in aria-label ${JSON.stringify(p.mute)}`);
  check(!p.cut.length && !p.small.length, `${tag}: nothing cut, tap targets >= 44px ${JSON.stringify([...p.cut, ...p.small].slice(0, 6))}`);
  check(p.glyphs >= minGlyphs, `${tag}: the board is drawn with shared glyphs (${p.glyphs} >= ${minGlyphs})`);
  if (shotDir) { const s = await c.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(shotDir, tag.replace(/\W+/g, "-") + ".png"), Buffer.from(s.data, "base64")); }
}
const LATE = "state.jade=123456;state.stage=9;state.wins=12;state.owned=[];state.formation=[null,null,null,null,null,null,null,null,null];['genbu','oni','luwu','seiryu','kirin','houou','tamamo','qiongqi','tengu','neko','neko','neko'].forEach((id,i)=>{state.owned.push({uid:state.uid,id:id,star:i<9?3:1});if(i<9)state.formation[i]=state.uid;state.uid++;})";
const sheetText = "(()=>{const s=document.querySelector('.sheet.open .sheetBox,.cardPop.open .popCard');return s?s.innerText.replace(/\\s+/g,' '):''})()";

async function closeSheet(c) { await c.ev("document.getElementById('sheetClose').scrollIntoView()"); await tapEl(c, "#sheetClose"); }

async function lang(c, base, l) {
  await open(c, base, l);
  await judge(c, `${l} board, new player`, 40);
  const names = await c.ev("({foe:bname(def('kappa')),tile:bname(def(state.shop[0])),guide:T('synFiveD'),hint:T('benchHint')})");
  await tapEl(c, "#synBar"); const guide = await c.ev(sheetText);
  check(guide.includes(names.guide) && guide.includes(names.hint), `${l}: (e) the guide sheet explains the board (${guide.length} characters)`);
  await closeSheet(c); await tapEl(c, "#enemyStage"); const foes = await c.ev(sheetText);
  check(foes.includes(names.foe), `${l}: (e) tapping the foes names them`);
  await closeSheet(c); await tapEl(c, "#shop .tile"); const card = await c.ev(sheetText);
  check(card.includes(names.tile), `${l}: (e) tapping a recruit card names the beast`);
  await c.ev("document.getElementById('popClose').click();state.jade=3;render();document.getElementById('refreshBtn').click()");
  await judge(c, `${l} toast`, 40);
  await open(c, base, l, LATE);
  await judge(c, `${l} board, 9 fielded, hell`, 60);
  await c.ev("document.getElementById('fightBtn').click()"); await sleep(1200);
  await judge(c, `${l} battle, 9 v 4`, 30);
}

async function chinese(c, base) { // once, script-independent
  await open(c, base, "zh", "state.owned=[];state.formation=state.formation.map(()=>null)");
  await judge(c, "zh board, empty bench", 30);
  await open(c, base, "zh");
  await c.ev("document.getElementById('fightBtn').click()"); await sleep(1500);
  await judge(c, "zh battle, first fight", 12);
  await c.ev("new Promise(r=>setTimeout(r,Math.max(0,lastBattle.sim.duration-1500)+1500))");
  await judge(c, "zh result", 16);
  await c.ev("document.getElementById('closeBattle').click();state.shop=['neko','tengu','genbu','kirin'];render()");
  const m = await c.ev(`(()=>{const g=s=>[...document.querySelectorAll(s)].map(e=>(e.querySelector('svg')||{dataset:{}}).dataset.glyph);
    const fr=[...document.querySelectorAll('.tile')].map(e=>{const s=getComputedStyle(e);return [s.borderTopStyle,s.borderTopWidth,s.borderTopColor].join(' ')});
    return {money:[...g('#jadeRes'),...g('.tileCost'),...g('#refreshBtn .n')],diamond:/[◆◇💎🔷🔹]/u.test(document.querySelector('.stage').innerText+document.querySelector('.topbar').innerText),fr,style:new Set(fr.map(f=>f.split(' ').slice(0,2).join())).size}})()`);
  check(m.money.length === 6 && m.money.every(x => x === "jade") && !m.diamond, `(d) one currency glyph, the jade ring (${m.money})`);
  check(new Set(m.fr).size === 4 && m.style === 4, `(d) four rarities, four frames that differ without colour too (${m.fr.join(" | ")})`);
  const chip = await c.ev("(()=>{const r=document.querySelector('.chip').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [chip] }); await sleep(650);
  await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  check((await c.ev(sheetText)).includes("河童"), "(e) a long press on a bench beast opens its sheet");
  // (f) last: the lib is blocked from here on
  const quiet = c.logs.length;
  await c.send("Network.setCacheDisabled", { cacheDisabled: true });
  await c.send("Network.setBlockedURLs", { urls: ["*fonts.googleapis.com*", "*fonts.gstatic.com*", "*dawn-glyph*"] });
  await open(c, base, "zh");
  const f = await c.ev("({lib:!!window.DawnGlyph,face:document.querySelector('#shop .tileFace').innerText.trim(),jade:document.getElementById('jadeRes').innerText,fight:document.getElementById('fightBtn').innerText})");
  check(!f.lib && /\p{L}/u.test(f.face) && /玉/.test(f.jade) && /攻/.test(f.fight), `(f) shared lib blocked: words stand in for glyphs (${JSON.stringify(f)})`);
  check(c.logs.length === quiet, `(f) and the game still runs ${c.logs.slice(quiet).join(" | ")}`);
}

(async () => {
  let srv = null;
  if (!url) { srv = await serve(opt("--root") ? path.resolve(opt("--root")) : undefined); url = `http://127.0.0.1:${srv.address().port}/`; }
  if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
  console.log("target " + url);
  const page = fn => withChrome(async c => {
    await c.send("Network.setBlockedURLs", { urls: ["*fonts.googleapis.com*", "*fonts.gstatic.com*"] });
    await c.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 1, mobile: true });
    await c.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    await fn(c);
    check(!c.logs.length, `no page errors ${c.logs.join(" | ")}`);
  }).catch(e => check(false, "harness: " + e.message));
  await Promise.all([ // two browsers: about 25 s in all
    page(async c => { await lang(c, url, "zh"); await lang(c, url, "en"); }),
    page(async c => { await lang(c, url, "ja"); await lang(c, url, "ko"); await chinese(c, url); }),
  ]);
  if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : "\nicon law holds");
  process.exit(fails ? 1 : 0);
})();
