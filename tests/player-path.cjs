#!/usr/bin/env node
/* Beastbrawl player path: the buttons are wired to the rules, and the game lives without storage or the settings lib. Exit 1 on any failure.
 *   node tests/player-path.cjs [--root <dir>]      --root judges another build (one with a broken wire must fail)
 * The rules and their numbers are pinned in game-logic.cjs, touch and long press in buttons.cjs / popups.cjs; presses here are DOM clicks.
 * Local builds only: it rewrites the save. Fails if broken:
 *  (a) card -> recruit, bench -> slot, badge -> merge, FIGHT -> result -> close: a press no longer does its part of a first game;
 *  (b) leaving during the replay loses the reward or the progress;
 *  (c) a language button does not change the board, or the choice is gone after a reload;
 *  (d) with storage blocked (private mode) the game does not start, recruit or fight;
 *  (e) with the shared settings lib blocked the language can no longer be changed.
 * A KNOWN line is an open bug with a todo: it does not fail the run. Once fixed it fails, until it is made a check().
 */
"use strict";
const path = require("path");
const { serve, sleep, withChrome } = require("./cdp.cjs");
const args = process.argv.slice(2), root = args.includes("--root") ? path.resolve(args[args.indexOf("--root") + 1]) : undefined;
let fails = 0, open = 0;
const check = (cond, m) => { if (!cond) fails++; console.log((cond ? "ok   " : "FAIL ") + m); };
const eq = (got, want, m) => { const g = JSON.stringify(got), w = JSON.stringify(want); check(g === w, g === w ? m : `${m}: got ${g}, want ${w}`); };
const knownBug = (fixed, m) => { if (fixed) check(false, "FIXED, turn into check(): " + m); else { open++; console.log("KNOWN " + m); } };
const FONTS = ["*fonts.googleapis.com*", "*fonts.gstatic.com*"];
const NOW = "[state.jade,state.stage,state.wins,state.owned.map(o=>o.id+o.star).join(' '),state.formation.map(u=>{const o=state.owned.find(x=>x.uid===u);return o?o.id:'-'}).join('')]";

async function run(c, url) {
  const press = (sel, i = 0) => c.ev(`document.querySelectorAll(${JSON.stringify(sel)})[${i}].click()`);
  const load = async () => {
    await c.ev("window.leaving=1");
    await c.send("Page.navigate", { url });
    for (let i = 0; i < 150; i++) { await sleep(100); try { if (await c.ev("!window.leaving&&document.readyState==='complete'&&document.querySelectorAll('#grid .slot').length===9")) return; } catch (e) {} }
    throw new Error("page never became ready");
  };
  const fresh = async () => { await c.ev("localStorage.clear()"); await load(); };
  const recruit = async id => { await c.ev(`state.shop=['${id}'];render()`); await press("#shop .tile"); await press("#popBuy"); };
  await c.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
  await c.send("Network.setBlockedURLs", { urls: FONTS });
  await c.send("Page.navigate", { url }); await sleep(500);

  // (a) + (b): a new player has 60 jade, kappa in slot 1 and neko in slot 7
  await fresh();
  await recruit("kappa"); await recruit("kappa");
  eq(await c.ev(NOW), [36, 1, 0, "kappa1 neko1 kappa1 kappa1", "-kappa-----neko-"], "(a) the recruit button on the card buys that beast, twice 12 jade");
  await press("#bench .chip:has(.mergeBadge)");
  eq(await c.ev(NOW), [36, 1, 0, "neko1 kappa2", "-------neko-"], "(a) pressing a beast with the 3→1 badge merges the three");
  await press("#bench .chip", 1); await press("#grid .slot", 0);
  eq(await c.ev(NOW), [36, 1, 0, "neko1 kappa2", "kappa------neko-"], "(a) bench then slot puts the beast on the board");
  await c.ev("state.owned.forEach(o=>o.star=3);render()"); // two 3-star beasts always beat stage 1
  await press("#fightBtn");
  check(await c.ev("document.getElementById('battleOverlay').classList.contains('open')"), "(a) FIGHT opens the battle");
  await load();
  eq(await c.ev(NOW), [76, 2, 1, "neko3 kappa3", "kappa------neko-"], "(b) leaving during the replay keeps the reward, the stage and the team");
  await press("#fightBtn"); await press("#closeBattle");
  eq(await c.ev("[document.getElementById('battleOverlay').classList.contains('open'),document.getElementById('jadeRes').textContent===String(state.jade),state.stage]"), [false, true, 3], "(a) the close button returns to a board with the new jade and the next stage");

  // the coach asks for exactly this last press
  await fresh();
  await recruit("kappa"); await press("#bench .chip"); await recruit("kappa"); await press("#bench .chip");
  const errors = c.logs.length;
  await press("#grid .slot", 4).catch(() => {});
  knownBug(c.logs.length === errors && await c.ev("document.querySelectorAll('#grid .slot').length===9&&state.formation.every(u=>!u||state.owned.some(o=>o.uid===u))"),
    "pick a beast, recruit its third copy, merge, press an empty slot: the merged-away beast is deployed and the board stops drawing");
  c.logs.length = errors;
  await load();
  eq(await c.ev(NOW), [36, 1, 0, "neko1 kappa2", "-------neko-"], "(b) a reload repairs that board");

  // (c)
  await fresh();
  const says = "document.querySelector('#shop .tile').getAttribute('aria-label').split(' ')[0]";
  await press('#langs [data-lang="en"]');
  const en = await c.ev(`[document.documentElement.lang,${says}]`);
  await load();
  eq([en, await c.ev(`[document.documentElement.lang,${says}]`)], [["en", "Recruit"], ["en", "Recruit"]], "(c) the EN button turns the board English, and a reload keeps it");

  // (e)
  await c.send("Network.setBlockedURLs", { urls: [...FONTS, "*dawn-game-settings*"] });
  await fresh();
  eq(await c.ev(`(()=>{const b=document.querySelector('#langs [data-lang="ja"]'),r=b.getBoundingClientRect(),seen=b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));b.click();return [!!window.DawnGameSettings,seen,document.documentElement.lang]})()`), [false, true, "ja"], "(e) settings lib blocked: the language buttons stay on the board and work");
  await c.send("Network.setBlockedURLs", { urls: FONTS });

  // (d)
  await c.ev("localStorage.clear()");
  await c.send("Page.addScriptToEvaluateOnNewDocument", { source: "for(const k of ['getItem','setItem','removeItem'])Storage.prototype[k]=()=>{throw new Error('storage blocked')}" });
  await load(); await recruit("neko"); await press("#fightBtn");
  eq(await c.ev("[state.owned.length,document.getElementById('battleOverlay').classList.contains('open')]"), [3, true], "(d) storage blocked: the game starts, recruits and fights");
  check(!c.logs.length, `no page errors ${c.logs.join(" | ")}`);
}

(async () => {
  const srv = await serve(root), url = `http://127.0.0.1:${srv.address().port}/`;
  await withChrome(c => run(c, url)).catch(e => check(false, "harness: " + e.message));
  srv.close();
  console.log(`\n${fails ? fails + " FAILED" : "player path holds"}${open ? `, ${open} known bug(s) open` : ""}`);
  process.exit(fails ? 1 : 0);
})();
