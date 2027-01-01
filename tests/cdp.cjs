/* Headless Chrome over CDP for this repo's tests: static server, page session, touch input. No npm dependency. */
"use strict";
const { spawn } = require("child_process"), http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const sleep = ms => new Promise(r => setTimeout(r, ms));

function serve(root = path.join(__dirname, "..")) {
  const types = { ".html": "text/html", ".js": "application/javascript", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
  const srv = http.createServer((q, s) => {
    const p = path.join(root, decodeURIComponent(q.url.split("?")[0]).replace(/^\/$/, "/index.html"));
    if (!p.startsWith(root) || !fs.existsSync(p)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { "content-type": types[path.extname(p)] || "application/octet-stream" }); fs.createReadStream(p).pipe(s);
  });
  return new Promise(r => srv.listen(0, "127.0.0.1", () => r(srv)));
}

/** Starts Chrome on a port Chrome picks itself (port 0; it writes the number to DevToolsActivePort in the profile) and
 *  returns its page's debugger URL. Rejects with the reason when Chrome is missing, quits or takes over START_MS. */
const START_MS = Number(process.env.CHROME_START_MS) || 60000;
async function startChrome(dir) {
  const ch = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--mute-audio", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  let err = "", dead = "";
  ch.stderr.on("data", d => { err = (err + d).slice(-600); });
  const gone = new Promise(r => {
    ch.on("error", e => { dead = `Chrome could not be started (${CHROME}): ${e.message}`; r(true); });
    ch.on("close", (code, sig) => { dead = dead || `Chrome quit while starting (${sig || "exit " + code})`; r(true); });
  });
  const stop = async () => { for (const sig of ["SIGTERM", "SIGKILL"]) { ch.kill(sig); if (await Promise.race([gone, sleep(5000)])) return; } };
  const page = async () => {
    const [port, id] = fs.readFileSync(path.join(dir, "DevToolsActivePort"), "utf8").split("\n");
    if (!id) return null; // half written
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(5000) })).json();
    return list.find(t => t.type === "page");
  };
  for (const end = Date.now() + START_MS; ;) {
    let p = null, why = "";
    try { p = await page(); } catch (e) { why = e.code === "ENOENT" ? "" : e.message; }
    if (p) return { url: p.webSocketDebuggerUrl, stop };
    const late = Date.now() > end && `Chrome did not open its debugging port within ${START_MS / 1000} s${why && ": " + why}`;
    const reason = dead || late;
    if (reason) { await stop(); throw new Error(reason + (err.trim() && "\n" + err.trim())); }
    await sleep(100);
  }
}

async function cdp(url) {
  const ws = new WebSocket(url);
  await new Promise((r, j) => { ws.addEventListener("open", r, { once: true }); ws.addEventListener("error", () => j(new Error("cannot connect to Chrome at " + url)), { once: true }); });
  let id = 0; const pend = new Map(), logs = [], subs = {};
  ws.addEventListener("message", ev => { const m = JSON.parse(ev.data); if (subs[m.method]) subs[m.method](m.params); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") logs.push("exception: " + m.params.exceptionDetails.text + " " + ((m.params.exceptionDetails.exception || {}).description || "")); });
  const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; const tm = setTimeout(() => rej(new Error("timeout " + method)), 15000); pend.set(n, m => { clearTimeout(tm); m.error ? rej(new Error(method + ": " + m.error.message)) : res(m.result); }); ws.send(JSON.stringify({ id: n, method, params })); });
  const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(expr.slice(0, 60) + " -> " + (r.exceptionDetails.exception || {}).description); return r.result.value; };
  return { send, ev, logs, on: (method, fn) => { subs[method] = fn; }, close: () => ws.close() };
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
/** Runs fn(c) in a fresh Chrome profile; Chrome and the profile are gone afterwards, whatever fn does. */
async function withChrome(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bb-chrome-"));
  let c, chrome;
  try {
    chrome = await startChrome(dir);
    c = await cdp(chrome.url);
    await c.send("Page.enable"); await c.send("Runtime.enable"); await c.send("Network.enable");
    return await fn(c);
  } finally { if (c) c.close(); if (chrome) await chrome.stop(); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) {} }
}

/** The folder given with --root <dir> (another build to judge), or undefined = this one. */
function rootArg(args = process.argv.slice(2)) { return args.includes("--root") ? path.resolve(args[args.indexOf("--root") + 1]) : undefined; }
/** Loads (or reloads) the game and waits until the new page has drawn its board. */
async function loadBoard(c, url) {
  await c.ev("window.leaving=1");
  await c.send("Page.navigate", { url });
  for (let i = 0; i < 150; i++) { await sleep(100); try { if (await c.ev("!window.leaving&&document.readyState==='complete'&&document.querySelectorAll('#grid .slot').length===9")) return; } catch (e) { /* page is changing */ } }
  throw new Error("page never became ready");
}
/** A player past the first fight: the whole board is out (shop, synergy row). The first visit itself is first-fight.cjs. */
const pastFirstFight = c => c.ev("state.fought=true;render();true");
/** Requests to block so that no test waits for Google Fonts. */
const FONTS = ["*fonts.googleapis.com*", "*fonts.gstatic.com*"];

/** Prints and counts results. A KNOWN line is an open bug with a todo: it does not fail the run; once fixed it fails, until it is made a check(). */
function reporter() {
  let fails = 0, open = 0;
  const check = (cond, m) => { if (!cond) fails++; console.log((cond ? "ok   " : "FAIL ") + m); };
  const eq = (got, want, m) => { const g = JSON.stringify(got), w = JSON.stringify(want); check(g === w, g === w ? m : `${m}: got ${g}, want ${w}`); };
  const knownBug = (fixed, m) => { if (fixed) check(false, "FIXED, turn into check(): " + m); else { open++; console.log("KNOWN " + m); } };
  const done = good => { console.log(`\n${fails ? fails + " FAILED" : good}${open ? `, ${open} known bug(s) open` : ""}`); process.exit(fails ? 1 : 0); };
  return { check, eq, knownBug, done };
}

module.exports = { serve, cdp, tap, tapEl, sleep, withChrome, reporter, rootArg, loadBoard, pastFirstFight, FONTS };
