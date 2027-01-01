#!/usr/bin/env node
/* Beastbrawl popups close on an outside press (canon conv-679, design lint T41). Exit 1 on any failure.
 *   node tests/popups.cjs [url] [--root <dir>] [--shots <dir>]
 * Default: this folder, served locally. --root judges another build (the one before the fix must fail).
 * Fails if broken, at 320x640, for the recruit card and every detail sheet (guide, next foes, beast):
 *  (a) a press that starts and ends outside the box does not close it, by finger or mouse, or leaves the board covered;
 *  (b) a press inside, or a drag that crosses the box edge either way, closes it;
 *  (c) an outside press and the close button differ: both give the focus back to the control that opened it;
 *  (d) the battle / result screen does not say it must be answered, closes on a stray press, or its close button does not close it.
 */
"use strict";
const fs = require("fs"), path = require("path");
const { serve, tap, tapEl, sleep, withChrome, pastFirstFight } = require("./cdp.cjs");
const args = process.argv.slice(2), opt = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const shots = opt("--shots");
let url = args.find(a => /^https?:/.test(a)), fails = 0;
const check = (cond, m) => { if (!cond) fails++; console.log((cond ? "ok   " : "FAIL ") + m); };

const mouse = (c, type, p) => c.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
async function press(c, from, to) { await mouse(c, "mousePressed", from); await mouse(c, "mouseMoved", to); await mouse(c, "mouseReleased", to); await sleep(120); }
const isOpen = (c, id) => c.ev(`document.getElementById('${id}').classList.contains('open')`);
const until = async (fn, ms = 3000) => { for (const end = Date.now() + ms; ;) { if (await fn()) return true; if (Date.now() > end) return false; await sleep(50); } };
const shot = async (c, name) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, name + ".png"), Buffer.from((await c.send("Page.captureScreenshot", { format: "png" })).data, "base64")); } };
// a point on the shade above the box, and one on the box that is no control
const POINTS = (id, box) => `(()=>{const s=document.getElementById('${id}'),b=document.getElementById('${box}'),r=b.getBoundingClientRect(),out={x:160,y:Math.round(r.top/2)};
  let inside=null;for(let y=r.top+6;y<r.bottom-6&&!inside;y+=6){const e=document.elementFromPoint(r.left+12,y);if(e&&b.contains(e)&&!e.closest('button'))inside={x:r.left+12,y};}
  return {out,inside,shade:document.elementFromPoint(out.x,out.y)===s}})()`;

async function popup(c, name, trigger, id, box, close) {
  // The box springs past its size while it opens: measure it only once it is still. On a loaded host a tap can last long
  // enough to be a long press, which opens another sheet: put that away and tap again.
  const still = () => c.ev(`document.getElementById('${id}').getAnimations({subtree:true}).every(a=>a.playState==='finished')`);
  const open = async () => {
    for (let i = 0; i < 4; i++) {
      await tapEl(c, trigger);
      if (await until(() => isOpen(c, id), 1000)) { await until(still); return true; }
      await c.ev("document.querySelectorAll('.sheet.open,.cardPop.open').forEach(e=>e.classList.remove('open'))");
    }
    return false;
  };
  const shut = () => until(async () => !(await isOpen(c, id)));
  const back = () => c.ev(`document.activeElement===document.querySelector(${JSON.stringify(trigger)})`);
  check(await open(), `${name}: opens`);
  const p = await c.ev(POINTS(id, box));
  if (!p.shade || !p.inside) return check(false, `harness: ${name}: no point outside or inside the box ${JSON.stringify(p)}`);
  await shot(c, name.replace(/ /g, "-"));
  const stays = async (how, act) => { await act(); const ok = await isOpen(c, id); check(ok, `(b) ${name}: stays open on ${how}`); if (!ok) await open(); };
  await stays("a tap inside", () => tap(c, p.inside.x, p.inside.y));
  await stays("a drag from inside to outside", () => press(c, p.inside, p.out));
  await stays("a drag from outside to inside", () => press(c, p.out, p.inside));
  await press(c, p.out, p.out);
  check(await shut(), `(a) ${name}: closes on a mouse press outside`);
  check(await back(), `(c) ${name}: an outside press gives the focus back`);
  if (!(await isOpen(c, id))) await open();
  await tap(c, p.out.x, p.out.y);
  check(await shut(), `(a) ${name}: closes on a tap outside`);
  check(await c.ev(`(()=>{const t=document.querySelector(${JSON.stringify(trigger)}),r=t.getBoundingClientRect();return t.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()`), `(a) ${name}: the board is free again`);
  await open(); await tapEl(c, close);
  check(await shut() && await back(), `(c) ${name}: the close button closes it and gives the focus back`);
}

async function run(c) {
  await c.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
  await c.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
  await c.send("Page.navigate", { url });
  let ready = false;
  for (let i = 0; i < 100 && !ready; i++) { await sleep(100); try { ready = await c.ev("document.readyState==='complete'&&typeof render==='function'&&!!document.querySelector('#grid .slot')&&!!document.querySelector('#lockBtn')"); } catch (e) {} }
  if (!ready) throw new Error("page never became ready");
  await pastFirstFight(c);
  await popup(c, "recruit card", ".tile", "cardPop", "popCard", "#popClose");
  await popup(c, "guide sheet", "#synBar", "sheet", "sheetBox", "#sheetClose");
  await popup(c, "foes sheet", "#enemyStage", "sheet", "sheetBox", "#sheetClose");
  for (let i = 0; i < 4 && !(await c.ev("!!document.getElementById('benchInfo')")); i++) { // same long-press guard
    await tapEl(c, ".chip");
    await until(() => c.ev("!!document.getElementById('benchInfo')"), 1000);
    await c.ev("document.getElementById('sheet').classList.remove('open')");
  }
  await popup(c, "beast sheet", "#benchInfo", "sheet", "sheetBox", "#sheetClose");
  await tapEl(c, ".chip");

  await tapEl(c, "#fightBtn"); await sleep(300);
  const why = await c.ev("document.getElementById('battleOverlay').getAttribute('data-must-answer')||''");
  check(why.split(/\s+/).length >= 3, `(d) battle: says why it must be answered (${why})`);
  await tap(c, 160, 30); await press(c, { x: 160, y: 30 }, { x: 160, y: 30 });
  check(await isOpen(c, "battleOverlay"), "(d) battle: a stray press does not end the round");
  for (let i = 0; i < 300 && await c.ev("roundLive"); i++) await sleep(200);
  await sleep(400); await shot(c, "result");
  await tap(c, 160, 30);
  check(await isOpen(c, "battleOverlay"), "(d) result: a stray press does not skip it");
  await tapEl(c, "#closeBattle");
  check(await until(async () => !(await isOpen(c, "battleOverlay"))), "(d) result: its button closes it");
  check(!c.logs.length, `no page errors ${c.logs.join(" | ")}`);
}

(async () => {
  let srv = null;
  if (!url) { srv = await serve(opt("--root") ? path.resolve(opt("--root")) : undefined); url = `http://127.0.0.1:${srv.address().port}/`; }
  console.log("target " + url);
  await withChrome(run).catch(e => check(false, "harness: " + e.message));
  if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : "\npopups hold");
  process.exit(fails ? 1 : 0);
})();
