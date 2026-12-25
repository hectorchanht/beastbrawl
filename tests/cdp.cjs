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
/** Runs fn(c) in a fresh Chrome profile; Chrome and the profile are gone afterwards, whatever fn does. */
async function withChrome(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bb-chrome-"));
  const port = 9300 + Math.floor(Math.random() * 2000);
  const ch = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, "--no-first-run", "--no-default-browser-check", "--mute-audio", "about:blank"], { stdio: "ignore" });
  let c;
  try {
    c = await cdp(port);
    await c.send("Page.enable"); await c.send("Runtime.enable"); await c.send("Network.enable");
    return await fn(c);
  } finally { if (c) c.close(); ch.kill(); await sleep(200); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
}

module.exports = { serve, cdp, tap, tapEl, sleep, withChrome };
