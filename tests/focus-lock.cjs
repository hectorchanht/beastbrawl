#!/usr/bin/env node
/* Beastbrawl GAME FOCUS LOCK + difficulty pin tests (headless Chrome over CDP, touch input). Exit 1 on any failure.
 *   node tests/focus-lock.cjs [url] [--shots <dir>]
 * url defaults to a local static server on this folder; pass https://beastbrawl.dawnstudio.app/ to test live.
 * Pins (dawn-games listing audit 2026-12-07, Hector GOLD 2026-11-21):
 *  (i)   a LOCK toggle sits in a top corner (>=44px hit, icon >=22px) and its icon/state swaps on each tap;
 *  (ii)  while locked, wheel / touch-drag / keys move nothing (page, battle log, arena) and nothing pops over the arena;
 *        after an unlock the same wheel DOES scroll the log (so the check is not vacuous);
 *  (iii) a round start (FIGHT) sets locked, even from unlocked;
 *  (iv)  the top difficulty (地獄, reached by tapping the one difficulty control) changes the named enemy numbers: 攻 x1.7, 命/氣血 x1.8, 速 x1.25, win jade x1.5,
 *        on screen and in the battle sim, and it persists across reload.
 * Run at 390x844 and 360x740. Needs Chrome (CHROME env to override the path).
 */
"use strict";
const { spawn } = require("child_process"), http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const args = process.argv.slice(2), shotDir = args.includes("--shots") ? args[args.indexOf("--shots") + 1] : null;
let url = args.find(a => /^https?:/.test(a));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const fail = m => { fails++; console.log("FAIL " + m); }, ok = m => console.log("ok   " + m);
const check = (cond, m) => (cond ? ok : fail)(m);

function serve() {
  const root = path.join(__dirname, "..");
  const types = { ".html": "text/html", ".js": "application/javascript", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
  const srv = http.createServer((q, s) => {
    const p = path.join(root, decodeURIComponent(q.url.split("?")[0]).replace(/^\/$/, "/index.html"));
    if (!p.startsWith(root) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(s);
  });
  return new Promise(r => srv.listen(0, "127.0.0.1", () => r(srv)));
}

async function cdp(port) {
  let list; for (let i = 0; i < 50; i++) { try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (list.find(t => t.type === "page")) break; } catch (e) {} await sleep(200); }
  const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0; const pend = new Map(), logs = [];
  ws.addEventListener("message", ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("exception: " + m.params.exceptionDetails.text + " " + ((m.params.exceptionDetails.exception || {}).description || "")); });
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; const tm = setTimeout(() => rej(new Error("timeout " + method)), 15000); pend.set(n, m => { clearTimeout(tm); m.error ? rej(new Error(method + ": " + m.error.message)) : res(m.result); }); ws.send(JSON.stringify({ id: n, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(expr.slice(0, 60) + " -> " + (r.exceptionDetails.exception || {}).description); return r.result.value; };
  return { send, ev, logs, close: () => ws.close() };
}

async function tap(c, x, y) {
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await sleep(40);
  await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(120);
}
async function tapEl(c, sel) {
  const r = await c.ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2}})()`);
  if (!r) throw new Error("no element " + sel);
  await tap(c, r.x, r.y);
}
async function drag(c, x, y0, y1) {
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= 3; i++) await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 + (y1 - y0) * i / 3 }] });
  await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(60);
}
async function wheel(c, x, y, dy) {
  await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: dy });
  await sleep(150);
}
async function ready(c) { // the Google Fonts stylesheet blocks the game script: wait for it to run
  for (let i = 0; i < 100; i++) { await sleep(150); try { if (await c.ev("typeof render==='function'&&!!document.querySelector('#grid .slot')")) return; } catch (e) {} }
  throw new Error("page never became ready");
}
const LOCKSTATE = "({state:document.getElementById('lockBtn').getAttribute('data-state'),pressed:document.getElementById('lockBtn').getAttribute('aria-pressed'),svg:document.getElementById('lockBtn').innerHTML})";
const POS = "(()=>{const l=document.getElementById('battleLog'),a=document.querySelector('.arena').getBoundingClientRect(),v=document.querySelector('.vsRow').getBoundingClientRect();return {sy:scrollY,sx:scrollX,de:document.documentElement.scrollTop,log:l.scrollTop,logOver:l.scrollHeight-l.clientHeight,at:Math.round(a.top),vt:Math.round(v.top),bt:Math.round(document.body.getBoundingClientRect().top)}})()";
const POPS = "(()=>{const vis=e=>{if(!e)return false;const s=getComputedStyle(e);return s.display!=='none'&&s.visibility!=='hidden'};return ['toast','cardPop','sheet'].filter(id=>{const e=document.getElementById(id);return id==='toast'?vis(e):e.classList.contains('open')})})()";

async function run(c, base, vw, vh) {
  const tag = `${vw}x${vh}`;
  await c.send("Emulation.setDeviceMetricsOverride", { width: vw, height: vh, deviceScaleFactor: 2, mobile: true });
  await c.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
  await c.send("Page.navigate", { url: base });
  await ready(c);
  await c.ev("localStorage.clear()"); // fresh player
  await c.send("Page.navigate", { url: base });
  await ready(c);

  // ---- (i) toggle present, top corner, sizes, icon swaps on tap
  const B = await c.ev(`(()=>{const b=document.getElementById('lockBtn');if(!b)return null;const r=b.getBoundingClientRect(),s=b.querySelector('svg');const sr=s?s.getBoundingClientRect():{width:0,height:0};
    const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {w:r.width,h:r.height,top:r.top,right:innerWidth-r.right,iw:sr.width,ih:sr.height,onTop:b.contains(hit),vw:innerWidth,scrollW:document.documentElement.scrollWidth,shared:b.hasAttribute('data-dawn-focus-lock')&&!!window.DawnFocusLock&&[...document.scripts].some(x=>x.src==='https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js')}})()`);
  if (!B) { fail(`${tag}: (i) #lockBtn missing`); return; }
  check(B.shared, `${tag}: (i) the toggle is the shared Dawn Focus Lock (dawnstudio.app/lib/dawn-focus-lock/v1), not a private copy`);
  check(B.w >= 44 && B.h >= 44, `${tag}: (i) lock hit area ${B.w}x${B.h} >= 44px`);
  check(B.iw >= 22 && B.ih >= 22, `${tag}: (i) lock icon ${B.iw}x${B.ih} >= 22px`);
  check(B.top <= 16 && B.right <= 16, `${tag}: (i) lock sits in the top-right corner (top ${B.top}px, right gap ${B.right}px)`);
  check(B.onTop, `${tag}: (i) nothing covers the lock button`);
  check(B.scrollW <= B.vw + 1, `${tag}: no horizontal overflow (${B.scrollW} <= ${B.vw})`);
  const s0 = await c.ev(LOCKSTATE);
  await tapEl(c, "#lockBtn"); const s1 = await c.ev(LOCKSTATE);
  await tapEl(c, "#lockBtn"); const s2 = await c.ev(LOCKSTATE);
  check(s0.state === "unlocked" && s0.pressed === "false", `${tag}: (i) starts unlocked on the formation screen (${s0.state})`);
  check(s1.state === "locked" && s1.pressed === "true" && s1.svg !== s0.svg, `${tag}: (i) one tap -> locked, icon swapped`);
  check(s2.state === "unlocked" && s2.svg === s0.svg, `${tag}: (i) second tap -> unlocked, icon swapped back`);
  if (shotDir) { const s = await c.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(shotDir, `formation-${tag}.png`), Buffer.from(s.data, "base64")); }

  // ---- (iv) difficulty: read 凡境 numbers, pick 地獄 on the start screen, compare
  const NUMS = "(()=>{const t=buildTeam(true);return {atk:t.map(f=>f.stats[0]),hp:t.map(f=>f.max),spd:t.map(f=>f.stats[2]),reward:winReward(),pills:[...document.querySelectorAll('#enemyStage .foeUnit .pill')].map(p=>p.textContent),diff:state.diff,raw:STAGEFOES[0].map(f=>scaled(def(f[0]),f[1]))}})()";
  const nN = await c.ev(NUMS);
  const hasSel = await c.ev("!!document.getElementById('diffBtn')");
  check(hasSel, `${tag}: (iv) difficulty selector on the start screen`);
  if (hasSel) {
    const seen = [];
    for (let i = 0; i < 3 && (await c.ev("state.diff")) !== "hell"; i++) { await tapEl(c, "#diffBtn"); seen.push(await c.ev("document.getElementById('diffBtn').textContent")); }
    check(seen.some(t => /地獄/.test(t)), `${tag}: (iv) taps cycle to a tier named 地獄 (${seen.join(" | ")})`);
    const nH = await c.ev(NUMS);
    const ratio = (a, b) => a.map((v, i) => +(v / b[i]).toFixed(2));
    const rA = ratio(nH.atk, nN.atk), rH = ratio(nH.hp, nN.hp), rS = ratio(nH.spd, nN.spd);
    const near = (arr, t) => arr.every(v => Math.abs(v - t) <= 0.05);
    check(nH.diff === "hell", `${tag}: (iv) tap selects 地獄 (${nH.diff})`);
    check(near(rA, 1.7), `${tag}: (iv) 地獄 enemy 攻 x1.7 (${rA.join(",")})`);
    check(near(rH, 1.8), `${tag}: (iv) 地獄 enemy 氣血 x1.8 (${rH.join(",")})`);
    check(near(rS, 1.25), `${tag}: (iv) 地獄 enemy 速 x1.25 (${rS.join(",")})`);
    check(Math.abs(nH.reward / nN.reward - 1.5) < 0.05, `${tag}: (iv) 地獄 win jade x1.5 (${nN.reward} -> ${nH.reward})`);
    check(JSON.stringify(nH.pills) !== JSON.stringify(nN.pills), `${tag}: (iv) enemy pills on screen change (${nN.pills.slice(0, 2)} -> ${nH.pills.slice(0, 2)})`);
    check(nN.atk.every((v, i) => v === nN.raw[i][0]), `${tag}: (iv) 凡境 keeps the original stage numbers (stage 1 unchanged)`);
    await c.send("Page.reload", {}); await sleep(300); await ready(c);
    check(await c.ev("state.diff") === "hell", `${tag}: (iv) 地獄 persists across reload`);
    if (shotDir) { const s = await c.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(shotDir, `hell-${tag}.png`), Buffer.from(s.data, "base64")); }
    await tapEl(c, "#diffBtn"); // 地獄 -> 凡境
    check(await c.ev("state.diff") === "norm", `${tag}: (iv) one more tap cycles back to 凡境`);
  }

  // a long round (sim: 8.5-10 s): stage 5 (4 foes) vs 2x 玄武★2 + 2x 鬼★2, so the battle log overflows and the round outlasts the gestures
  const SETUP = `(()=>{state.stage=5;state.owned=[];state.formation=[null,null,null,null,null,null,null,null,null];
    ['genbu','genbu','oni','oni'].forEach((id,i)=>{state.owned.push({uid:state.uid,id:id,star:2});state.formation[[0,1,2,7][i]]=state.uid++;});
    saveGame();render();return true})()`;
  await c.ev(SETUP);
  // ---- (iii) round start sets locked (from unlocked)
  check((await c.ev(LOCKSTATE)).state === "unlocked", `${tag}: (iii) unlocked before FIGHT`);
  await tapEl(c, "#fightBtn");
  await sleep(150);
  const r0 = await c.ev(LOCKSTATE);
  // the sim is random: re-fight until the round lasts >= 8.5 s so every gesture below lands mid-round
  for (let i = 0; i < 8 && (await c.ev("lastBattle.sim.duration")) < 8500; i++) {
    await tapEl(c, "#closeBattle"); await c.ev(SETUP); await tapEl(c, "#fightBtn"); await sleep(150);
  }
  const roundT0 = Date.now(), roundMs = await c.ev("lastBattle.sim.duration");
  check(r0.state === "locked" && r0.pressed === "true", `${tag}: (iii) FIGHT (round start) -> locked (${r0.state})`);
  const LB = await c.ev("(()=>{const b=document.getElementById('lockBtn').getBoundingClientRect(),h=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return {top:b.top,onTop:document.getElementById('lockBtn').contains(h)}})()");
  check(LB.onTop && LB.top <= 16, `${tag}: (i) lock stays reachable in the top corner over the battle arena`);
  if (shotDir) { const s = await c.send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(shotDir, `battle-locked-${tag}.png`), Buffer.from(s.data, "base64")); }

  // ---- (ii) while locked nothing scrolls or shifts, nothing pops over the arena
  const p0 = await c.ev(POS);
  const logC = await c.ev("(()=>{const r=document.getElementById('battleLog').getBoundingClientRect(),b=Math.min(r.bottom,document.querySelector('.battleBtns').getBoundingClientRect().top);return {x:r.left+r.width/2,y:(r.top+b)/2,h:b-r.top}})()");
  if (logC.h < 10) fail(`${tag}: harness: battle log not on screen (${Math.round(logC.h)}px)`);
  await wheel(c, logC.x, logC.y, 400);
  await drag(c, logC.x, logC.y + logC.h * 0.35, logC.y - logC.h * 0.35);
  await drag(c, vw / 2, vh * 0.25, vh * 0.7);
  await c.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "PageDown", code: "PageDown", windowsVirtualKeyCode: 34 }); await c.send("Input.dispatchKeyEvent", { type: "keyUp", key: "PageDown", code: "PageDown", windowsVirtualKeyCode: 34 });
  await sleep(200);
  const p1 = await c.ev(POS), pops = await c.ev(POPS), still = await c.ev(LOCKSTATE);
  if (Date.now() - roundT0 > roundMs) fail(`${tag}: harness: gestures outlasted the round (${roundMs} ms)`);
  check(still.state === "locked", `${tag}: (ii) still locked mid-round`);
  check(p1.sy === p0.sy && p1.de === p0.de && p1.bt === p0.bt, `${tag}: (ii) locked: page did not scroll (scrollY ${p0.sy}->${p1.sy})`);
  check(p1.log === p0.log, `${tag}: (ii) locked: battle log did not scroll (${p0.log}->${p1.log}, overflow ${p0.logOver}px)`);
  check(p1.at === p0.at && p1.vt === p0.vt, `${tag}: (ii) locked: arena did not shift (${p0.vt}->${p1.vt})`);
  check(pops.length === 0, `${tag}: (ii) nothing popped over the arena mid-round (${pops.join(",") || "none"})`);
  // non-vacuous: unlock mid-round, the same wheel now scrolls the log
  if (p0.logOver > 20) {
    await tapEl(c, "#lockBtn");
    const u = await c.ev(LOCKSTATE);
    check(u.state === "unlocked", `${tag}: (i) mid-round manual unlock honoured`);
    await sleep(250); // let the scroller re-form after overflow-y:hidden is lifted
    await wheel(c, logC.x, logC.y, 400);
    let p2 = await c.ev(POS);
    if (!(p2.log > p1.log)) { await wheel(c, logC.x, logC.y, 400); p2 = await c.ev(POS); }
    check(p2.log > p1.log, `${tag}: (ii) control: unlocked, the same wheel scrolls the log (${p1.log}->${p2.log})`);
  } else fail(`${tag}: (ii) control impossible: battle log does not overflow (${p0.logOver}px)`);

  // round end -> released; back to formation. Re-lock by hand first: the round end must still release it.
  const t1 = Date.now();
  if (await c.ev("roundLive")) await tapEl(c, "#lockBtn");
  let end; for (let i = 0; i < 240; i++) { await sleep(250); end = await c.ev(LOCKSTATE); if (end.state === "unlocked") break; }
  check(end.state === "unlocked", `${tag}: round end leaves the screen unlocked (${end.state}; gestures took ${t1 - roundT0} ms of a ${roundMs} ms round)`);
  // and a second round re-pins after a manual unlock
  await tapEl(c, "#closeBattle"); await sleep(200);
  await tapEl(c, "#fightBtn"); await sleep(150);
  check((await c.ev(LOCKSTATE)).state === "locked", `${tag}: (iii) next round start re-pins the lock`);
  await sleep(200);
  if (c.logs.length) fail(`${tag}: page errors: ${c.logs.join(" | ")}`); else ok(`${tag}: no page errors`);
}

(async () => {
  let srv = null;
  if (!url) { srv = await serve(); url = `http://127.0.0.1:${srv.address().port}/`; }
  if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bb-chrome-"));
  const port = 9300 + Math.floor(Math.random() * 500);
  const ch = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--mute-audio", "about:blank"], { stdio: "ignore" });
  let c;
  try {
    c = await cdp(port);
    await c.send("Page.enable"); await c.send("Runtime.enable");
    // hermetic: the web-font stylesheet is render-blocking and off-box; the pins test game logic, not fonts
    await c.send("Network.enable"); await c.send("Network.setBlockedURLs", { urls: ["*fonts.googleapis.com*", "*fonts.gstatic.com*"] });
    console.log("target " + url);
    await run(c, url, 390, 844);
    c.logs.length = 0;
    await run(c, url, 360, 740);
  } catch (e) { fail("harness: " + e.message); }
  finally { if (c) c.close(); ch.kill(); if (srv) srv.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
  console.log(fails ? `\n${fails} FAILED` : "\nall pins hold");
  process.exit(fails ? 1 : 0);
})();
