#!/usr/bin/env node
/* Beastbrawl buttons (canon conv-676 / conv-677, design lint T36 / T37). Exit 1 on any failure.
 *   node tests/buttons.cjs [url] [--root <dir>] [--shots <dir>]
 * Fails if broken, at 320x640, in dark and light:
 *  (a) a plain button on the board, recruit card, detail sheet, battle or result does not wear the shared .btn;
 *  (b) a .btn has neither a fill nor a border that stands out (>= 1.2:1) from what is behind it, or is under 44px;
 *  (c) a picked bench beast has no visible detail button, or it does not open that beast's sheet (twin of the long press);
 *  (d) with the shared lock lib blocked, the fallback lock button is not a visible .btn.
 */
"use strict";
const fs = require("fs"), path = require("path");
const { serve, tapEl, sleep, withChrome, pastFirstFight } = require("./cdp.cjs");
const args = process.argv.slice(2), opt = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const shots = opt("--shots");
let url = args.find(a => /^https?:/.test(a)), fails = 0;
const check = (cond, m) => { if (!cond) fails++; console.log((cond ? "ok   " : "FAIL ") + m); };

// buttons that are a component of their own (slot, bench chip, recruit tile, synergy row, foes, difficulty) or come from a shared lib
const PROBE = `(() => {
  const OWN = '.slot,.chip,.tile,.synBar,.foeStage,#diffBtn,.langs button,.dawn-lock-toggle,.dgs-gear,.dgs-veil *,.dawn-redeem *';
  const rgb = c => { const m = (c.match(/[\\d.]+/g) || [0, 0, 0, 0]).map(Number); return m.length > 3 ? m : [...m, 1]; };
  const over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = c => { const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const ground = el => { const up = []; for (let p = el; p; p = p.parentElement) up.push(rgb(getComputedStyle(p).backgroundColor)); return up.reverse().reduce((b, a) => over(a, b), [255, 255, 255, 1]); };
  const out = [];
  for (const el of document.querySelectorAll('button')) {
    const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (r.width < 2 || !(top && el.contains(top)) || el.matches(OWN)) continue;
    const s = getComputedStyle(el), g = ground(el.parentElement), edge = parseFloat(s.borderTopWidth) ? ratio(over(rgb(s.borderTopColor), g), g) : 1;
    out.push({ id: el.id || el.className, btn: el.classList.contains('btn'), edge: +Math.max(edge, ratio(over(rgb(s.backgroundColor), g), g)).toFixed(2), min: Math.round(Math.min(r.width, r.height)) });
  }
  return out;
})()`;

async function open(c, url) {
  await c.send("Page.navigate", { url });
  for (let i = 0; i < 100; i++) { await sleep(100); try { if (await c.ev("document.readyState==='complete'&&typeof render==='function'&&!!document.querySelector('#grid .slot')&&!!document.querySelector('#lockBtn')")) return; } catch (e) {} }
  throw new Error("page never became ready");
}
async function judge(c, tag, want) {
  await sleep(500);
  const b = await c.ev(PROBE), ids = b.map(x => x.id);
  check(want.every(w => ids.includes(w)), `${tag}: shows ${want} (${ids})`);
  check(b.every(x => x.btn), `(a) ${tag}: every plain button wears .btn ${JSON.stringify(b.filter(x => !x.btn).map(x => x.id))}`);
  check(b.every(x => x.edge >= 1.2 && x.min >= 44), `(b) ${tag}: visible edge, 44px ${JSON.stringify(b.map(x => [x.id, x.edge, x.min]))}`);
  if (shots) { fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, tag.replace(/ /g, "-") + ".png"), Buffer.from((await c.send("Page.captureScreenshot", { format: "png" })).data, "base64")); }
}

async function run(c, scheme) {
  await c.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 640, deviceScaleFactor: 2, mobile: true });
  await c.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
  await c.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] });
  await open(c, url);
  await pastFirstFight(c);
  await judge(c, scheme + " board", ["refreshBtn", "fightBtn"]);
  await tapEl(c, ".tile"); await judge(c, scheme + " card", ["popBuy", "popDetail", "popClose"]);
  await tapEl(c, "#popClose");
  const before = await c.ev("document.querySelector('.chip').getBoundingClientRect().left");
  await tapEl(c, ".chip"); await sleep(400);
  const twin = await c.ev("(()=>{const b=document.getElementById('benchInfo');return b&&{label:b.getAttribute('aria-label'),left:document.getElementById('bench').getBoundingClientRect().left}})()");
  check(!!twin && /河童/.test(twin.label), `(c) ${scheme}: a picked beast shows its detail button ${JSON.stringify(twin)}`);
  if (twin) {
    await judge(c, scheme + " picked", ["benchInfo"]);
    check(Math.abs(twin.left + 3 - before) < 1.5, `(c) ${scheme}: the bench does not shift on select (${twin.left} vs chip ${before})`);
    await tapEl(c, "#benchInfo");
    check(/河童/.test(await c.ev("document.getElementById('sheet').classList.contains('open')&&document.getElementById('sheetBox').innerText")), `(c) ${scheme}: and it opens that beast's sheet`);
    await judge(c, scheme + " sheet", ["sheetClose"]);
    await tapEl(c, "#sheetClose");
    await tapEl(c, ".chip");
    check(await c.ev("!document.getElementById('benchInfo')"), `(c) ${scheme}: unpicked, the button is gone`);
  }
  await tapEl(c, "#fightBtn"); await judge(c, scheme + " battle", ["speedBtn"]);
  for (let i = 0; i < 300 && !(await c.ev("getComputedStyle(document.getElementById('closeBattle')).display!=='none'")); i++) await sleep(200);
  await judge(c, scheme + " result", ["closeBattle"]);
  check(!c.logs.length, `${scheme}: no page errors ${c.logs.join(" | ")}`);
  await c.send("Network.setCacheDisabled", { cacheDisabled: true });
  await c.send("Network.setBlockedURLs", { urls: ["*dawn-focus-lock*"] });
  await open(c, url);
  await judge(c, scheme + " lock fallback", ["lockBtn"]);
}

(async () => {
  let srv = null;
  if (!url) { srv = await serve(opt("--root") ? path.resolve(opt("--root")) : undefined); url = `http://127.0.0.1:${srv.address().port}/`; }
  console.log("target " + url);
  for (const scheme of ["dark", "light"]) await withChrome(c => run(c, scheme)).catch(e => check(false, "harness: " + e.message));
  if (srv) srv.close();
  console.log(fails ? `\n${fails} FAILED` : "\nbuttons hold");
  process.exit(fails ? 1 : 0);
})();
