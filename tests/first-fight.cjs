#!/usr/bin/env node
/* First fight (Supercell quality gate S2/S5/S6/S7). Exit 1 on any failure.
 *   node tests/first-fight.cjs [--root <dir> | --url https://beastbrawl.dawnstudio.app/]
 * Fails if broken, on a 360x740 phone:
 *  (a) a new player sees more than the board, the bench, the difficulty row and FIGHT (shop and synergies come later);
 *  (b) the first fight needs more than one tap, or FIGHT is not the biggest button;
 *  (c) the shop and the synergy row do not appear after that fight, or a returning player loses them;
 *  (d) the guide does not show who beats whom as a ring of five, or the ring disagrees with the rules. */
"use strict";
const { serve, sleep, tapEl, withChrome, reporter, rootArg, FONTS } = require("./cdp.cjs");
const { check, eq, done } = reporter();
const at = process.argv.indexOf("--url"), live = at > 0 ? process.argv[at + 1] : null;
const SEEN = "['#grid','#bench','#diffBtn','#fightBtn','#synBar','#shop','#refreshBtn'].filter(q=>{const e=document.querySelector(q);return e&&e.getBoundingClientRect().height>0})";

async function run(c, url) {
  await c.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 1, mobile: true });
  await c.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await c.send("Network.setBlockedURLs", { urls: FONTS });
  const load = async () => {
    await c.ev("window.leaving=1"); await c.send("Page.navigate", { url });
    for (let i = 0; i < 150; i++) { await sleep(100); try { if (await c.ev("!window.leaving&&document.readyState==='complete'&&document.querySelectorAll('#grid .slot').length===9")) return; } catch (e) { /* page is changing */ } }
    throw new Error("page never became ready");
  };
  await load(); await c.ev("localStorage.clear()"); await load();
  eq(await c.ev(SEEN), ["#grid", "#bench", "#diffBtn", "#fightBtn"], "(a) first visit: board, bench, difficulty and FIGHT only");
  const big = await c.ev("(()=>{const a=e=>{const r=e.getBoundingClientRect();return r.width*r.height},v=[...document.querySelectorAll('.btn')].filter(e=>a(e)>0).sort((x,y)=>a(y)-a(x));return v[0].id})()");
  eq(big, "fightBtn", "(b) FIGHT is the biggest button");
  eq(await c.ev("[...document.querySelectorAll('.coachGlow')].map(e=>e.id)"), ["fightBtn"], "(b) the coach points at FIGHT and nothing else");
  await tapEl(c, "#fightBtn");
  check(await c.ev("document.getElementById('battleOverlay').classList.contains('open')&&lastBattle.sim.events.length>0"), "(b) one tap starts the first fight");
  await c.ev("document.getElementById('closeBattle').click()");
  const all = ["#grid", "#bench", "#diffBtn", "#fightBtn", "#synBar", "#shop", "#refreshBtn"];
  eq(await c.ev(SEEN), all, "(c) after the fight the shop and the synergy row are there");
  check(await c.ev("document.querySelectorAll('#shop .coachGlow').length===4"), "(c) and the coach points at recruiting");
  await load(); eq(await c.ev(SEEN), all, "(c) a returning player keeps them");
  await tapEl(c, "#synBar");
  const ring = await c.ev("(()=>{const r=document.querySelector('#sheetBox .ring');if(!r)return null;const b=r.getBoundingClientRect();return {signs:r.querySelectorAll('span svg').length,arrows:r.querySelectorAll('path[marker-end]').length,w:b.width,fits:b.left>=0&&b.right<=innerWidth,says:r.getAttribute('aria-label'),want:ELS.map(e=>elN(e)+' → '+elN(COUNTER[e]))}})()");
  check(ring && ring.signs === 5 && ring.arrows === 5 && ring.w >= 140 && ring.fits, "(d) the guide shows five signs and five arrows in a ring " + JSON.stringify(ring && [ring.signs, ring.arrows, ring.w, ring.fits]));
  check(ring && ring.want.every(w => ring.says.includes(w)), "(d) the ring says what the rules do: " + (ring && ring.says));
  eq(c.logs, [], "no page errors");
}
(async () => {
  const srv = live ? null : await serve(rootArg()), url = live || `http://127.0.0.1:${srv.address().port}/`;
  try { await withChrome(c => run(c, url)); } finally { if (srv) srv.close(); }
  done("first-fight");
})().catch(e => { console.error("FAIL", e.message); process.exit(1); });
