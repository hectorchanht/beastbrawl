// beastbrawl — 遊戲畫面第一法 pins (fleet screen-first audit, 2026-12-07).
// Fails if broken, at 360x740 (narrowest phone), first screen after load:
//   (a) no redeem box / code input, no language control, no tester message on the first screen
//   (b) exactly one ⚙ (shared Dawn Game Settings), >=44px, not overlapping any other visible control
//   (c) ⚙ opens the sheet; language + redeem (+ sound where the game has it) are inside and still work:
//       switching to English changes the game's language key and the sheet's labels; DAWN222 sets the tester
//       unlock flag and Clear removes it (the DAWN222 path is unchanged)
//   (d) the shared lib the page asks for is byte-identical to the pinned MD5; no page errors
// This game has no sound switch, so none is looked for (todo coverage-no-sound-switch).
// Usage:
//   node tests/screen-first.mjs                         # the repo's index.html, served locally
//   node tests/screen-first.mjs --root <dir>            # any other build: a full copy of the site (a broken one must fail)
//   node tests/screen-first.mjs --url https://beastbrawl.dawnstudio.app/ # the live site
//   --shot out.png saves the 360x740 first screen. DGS_LIB=/path/dawn-game-settings.js serves that file in
//   place of the shared copy (before it is live).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import cdp from "./cdp.cjs";
const { serve, sleep, tapEl, withChrome, reporter } = cdp;

const gearCover = () => {
  const W = innerWidth, H = innerHeight;
  const vis = (el) => { for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return false; } const q = el.getBoundingClientRect(); return q.width > 2 && q.height > 2 && q.bottom > 0 && q.top < H && q.right > 0 && q.left < W; };
  const g = document.querySelector(".dgs-gear"); if (!g || !vis(g)) return null; const r = g.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  if (top !== g && !g.contains(top)) return ["(⚙ itself is covered by " + (top ? top.tagName + "#" + top.id : "nothing") + ")"];
  const hit = (q) => q.left < r.right - 1 && q.right > r.left + 1 && q.top < r.bottom - 1 && q.bottom > r.top + 1;
  const out = [];
  for (const e of document.querySelectorAll("body *")) {
    if (g.contains(e) || e.contains(g) || e.closest(".dgs-veil")) continue;
    const ctrl = e.matches("button,select,input,[role=button],a[href]");
    const ownText = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!(ctrl || ownText) || !vis(e)) continue;
    let boxes = [e.getBoundingClientRect()];
    if (!ctrl) { boxes = []; for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); boxes.push(...rg.getClientRects()); } }
    if (boxes.some(hit)) out.push((e.id ? "#" + e.id + " " : "") + (e.innerText || e.getAttribute("aria-label") || "").trim().slice(0, 20));
  }
  return out;
};
// maxControls 18 -> 20 (2026-12-07): +1 GAME FOCUS LOCK toggle, +1 difficulty selector — both required on the play
// screen by the dawn-games listing audit (Hector GOLD 2026-11-21 lock; difficulty doctrine). Settings stay behind ⚙.
// 20 -> 22 (2026-12-25, icon law conv-1771): the words left the board for detail sheets, and each sheet needs its one
// way in: the synergy row opens the guide, the foes open "next foes". Both were already on screen as plain text.
const MAX_CONTROLS = 22;
const LIB_URL = "https://dawnstudio.app/lib/dawn-game-settings/v1/dawn-game-settings.js";
const LIB_MD5 = "9fb2de3978da844b36e9a36433ef20d9";

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const { check, done } = reporter();
const server = opt("--url") ? null : await serve(opt("--root") ? path.resolve(opt("--root")) : undefined);
const url = opt("--url") || `http://127.0.0.1:${server.address().port}/`;

async function run(c) {
const call = (fn) => c.ev(`(${fn})()`);
let libServed = null;
c.on("Fetch.requestPaused", async (p) => {
  try {
    if (process.env.DGS_LIB) libServed = fs.readFileSync(process.env.DGS_LIB);
    else { const r = await fetch(p.request.url); if (r.ok) libServed = Buffer.from(await r.arrayBuffer()); }
  } catch (e) { console.log("      shared lib: " + e.message); }
  if (!libServed) return c.send("Fetch.failRequest", { requestId: p.requestId, errorReason: "Failed" });
  return c.send("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "text/javascript" }], body: libServed.toString("base64") });
});
await c.send("Fetch.enable", { patterns: [{ urlPattern: LIB_URL + "*" }] });
await c.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
await c.send("Emulation.setTouchEmulationEnabled", { enabled: true });
await c.send("Page.navigate", { url });
await sleep(5000); // DAWN TESTER UNLOCK + settings retries settle (<=4.2s)

const first = await call(() => {
  const W = innerWidth, H = innerHeight;
  const vis = (el) => { for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) return false; } const q = el.getBoundingClientRect(); return q.width > 2 && q.height > 2 && q.bottom > 0 && q.top < H && q.right > 0 && q.left < W; };
  const lab = (e) => (e.innerText || e.value || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 30);
  const ctrls = [...document.querySelectorAll("button,select,input,[role=button],a[href]")].filter(vis);
  const langRe = /^(🌐.*|繁|简|EN|日|한|繁中|繁體中文|English|日本語|한국어)$/i;
  const lang = ctrls.filter((e) => e.hasAttribute("data-lang") || e.tagName === "SELECT" && /lang/i.test(e.id + e.className) || langRe.test(lab(e))).map(lab);
  const redeem = [...document.querySelectorAll("#dawnRedeem,#dawnRedeemInput,.dawn-redeem")].filter(vis).length;
  const text = document.body.innerText;
  const testerMsg = /測試解鎖|Tester unlock|DAWN222/.test([...document.querySelectorAll("body *")].filter((e) => !e.children.length && vis(e)).map((e) => e.textContent).join("\n"));
  const gears = [...document.querySelectorAll(".dgs-gear")].filter(vis);
  const g = gears[0] && gears[0].getBoundingClientRect();
  return { lang, redeem, testerMsg, gears: gears.length, gw: g ? g.width : 0, gh: g ? g.height : 0, persistent: ctrls.map(lab), libMounted: !!window.DawnGameSettingsMounted };
});
first.overlaps = await call(gearCover) || [];
if (opt("--shot")) fs.writeFileSync(opt("--shot"), Buffer.from((await c.send("Page.captureScreenshot", { format: "png" })).data, "base64"));
console.log(`      first screen controls (${first.persistent.length}): ${JSON.stringify(first.persistent)}`);
check(first.redeem === 0, `(a) no redeem box on the first screen (found ${first.redeem})`);
check(first.lang.length === 0, `(a) no language control on the first screen (found ${JSON.stringify(first.lang)})`);
check(!first.testerMsg, "(a) no tester-unlock message on the first screen");
check(first.libMounted && first.gears === 1, `(b) exactly one ⚙ from the shared lib (found ${first.gears})`);
check(first.gw >= 44 && first.gh >= 44, `(b) ⚙ hit area >= 44px (${first.gw}x${first.gh})`);
check(first.overlaps.length === 0, `(b) ⚙ covers no control or HUD text on the first screen (${JSON.stringify(first.overlaps)})`);
check(first.persistent.length <= MAX_CONTROLS, `(b) first-screen controls ${first.persistent.length} <= ${MAX_CONTROLS}`);

// (c) sheet holds the moved controls and they still work
if (first.gears === 1) {
  const unlock = 'localStorage.getItem("dawn-tester-unlock")', isOpen = 'document.getElementById("dgsVeil").classList.contains("on")';
  await tapEl(c, ".dgs-gear"); await sleep(250);
  const inSheet = await call(() => {
    const s = document.getElementById("dgsSheet"), vis = (e) => !!e && e.getBoundingClientRect().height > 2 && getComputedStyle(e).visibility !== "hidden";
    return { open: vis(s), lang: vis(s.querySelector("#langs")), redeem: vis(s.querySelector("#dawnRedeem")) };
  });
  check(inSheet.open, "(c) ⚙ opens the settings sheet");
  check(inSheet.lang, "(c) language control is inside the sheet and visible");
  check(inSheet.redeem, "(c) redeem box is inside the sheet and visible");
  await tapEl(c, '#dgsSheet [data-lang="en"]'); await sleep(1100);
  const after = await c.ev('({ key: localStorage.getItem("sd_lang"), html: document.documentElement.lang, title: document.getElementById("dgsTitle").textContent })');
  check(after.key === "en" && after.html === "en", `(c) English picked in the sheet reaches the game (key=${after.key} html=${after.html})`);
  check(after.title === "⚙ Settings", `(c) sheet labels follow the language (${after.title})`);
  const redeem = async (code) => { await tapEl(c, "#dgsSheet #dawnRedeemInput"); await c.send("Input.insertText", { text: code }); await tapEl(c, "#dgsSheet #dawnRedeemBtn"); await sleep(200); return c.ev(unlock); };
  check(await redeem("DAWN111") === null, "(c) a wrong code unlocks nothing");
  check(await redeem("DAWN222") === "1", "(c) DAWN222 redeemed inside the sheet sets the tester unlock");
  await tapEl(c, "#dgsSheet #dawnRedeemClear"); await sleep(200);
  check(await c.ev(unlock) === null, "(c) Clear inside the sheet removes it");
  await tapEl(c, "#dgsClose"); await sleep(150);
  check(!await c.ev(isOpen), "(c) ✕ closes the sheet");
}
const md5 = libServed && crypto.createHash("md5").update(libServed).digest("hex");
check(md5 === LIB_MD5, `(d) shared lib served byte-identical to the pinned MD5 (${md5})`);
check(!c.logs.length, `(d) no page errors ${c.logs.join(" | ")}`);
}

await withChrome(run).catch((e) => check(false, "harness: " + e.message));
if (server) server.close();
done("screen first holds");
