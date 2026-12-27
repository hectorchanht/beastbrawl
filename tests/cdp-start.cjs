#!/usr/bin/env node
/* Chrome start-up of the test harness (tests/cdp.cjs). Exit 1 on any failure.
 *   node tests/cdp-start.cjs [--harness <file>] [--runs <n>]
 * --harness judges another copy (the one before the fix must fail). --runs = size of the parallel burst (default 6).
 * Fails if broken:
 *  (a) another program on a debugging port the harness would guess stops the start;
 *  (b) a Chrome that needs 12 s to come up (a loaded host) stops the start;
 *  (c) a burst of parallel starts loses one, or two of them share a browser;
 *  (d) a Chrome that quits, never answers or does not exist gives anything but an error that says so;
 *  (e) a finished run leaves its Chrome or its profile folder behind.
 */
"use strict";
const { spawn, execFileSync } = require("child_process"), fs = require("fs"), http = require("http"), os = require("os"), path = require("path");
const args = process.argv.slice(2), opt = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const harness = path.resolve(opt("--harness") || path.join(__dirname, "cdp.cjs")), runs = Number(opt("--runs")) || 6;
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "bb-start-")));
let fails = 0;
const check = (cond, m) => { if (!cond) fails++; console.log((cond ? "ok   " : "FAIL ") + m); };

// One start in its own process and temp folder. Math.random is fixed at 0, so a guessed port is always the first of its range.
let seq = 0;
function start(env = {}, mark = "x") {
  const dir = path.join(tmp, "run-" + ++seq); fs.mkdirSync(dir);
  const code = `Math.random=()=>${env.RANDOM || 0};require(${JSON.stringify(harness)}).withChrome(async c=>{await c.ev("window.mark=${mark}");await new Promise(r=>setTimeout(r,300));return c.ev("window.mark")}).then(v=>console.log("GOT "+v),e=>{console.log("ERR "+e.message);process.exit(1)})`;
  return new Promise(res => {
    const t0 = Date.now(), p = spawn(process.execPath, ["-e", code], { env: { ...process.env, CHROME, ...env, TMPDIR: dir } });
    let out = ""; p.stdout.on("data", d => (out += d)); p.stderr.on("data", d => (out += d));
    p.on("close", code => res({ code, out: out.trim(), ms: Date.now() - t0, dir }));
  });
}
const script = (name, body) => { const f = path.join(tmp, name); fs.writeFileSync(f, "#!/bin/sh\n" + body + "\n", { mode: 0o755 }); return f; };
const last = r => r.out.split("\n").find(l => /^(GOT|ERR)|Error/.test(l)) || r.out.slice(0, 160);

(async () => {
  try {
    const busy = http.createServer((q, s) => { s.writeHead(404); s.end(); });
    await new Promise((r, j) => { busy.on("error", j); busy.listen(9300, "127.0.0.1", r); });
    let r = await start({}, "1");
    busy.close();
    check(r.out === "GOT 1", `(a) port 9300 taken by another program: ${last(r)}`);

    r = await start({ CHROME: script("slow", `sleep 12\nexec "${CHROME}" "$@"`), RANDOM: "0.3" }, "2");
    check(r.out === "GOT 2", `(b) Chrome comes up after 12 s: ${last(r)}`);

    const burst = await Promise.all(Array.from({ length: runs }, (_, i) => start({ RANDOM: "0.6" }, String(i + 10))));
    const good = burst.filter((b, i) => b.out === "GOT " + (i + 10)).length;
    check(good === runs, `(c) ${good}/${runs} parallel starts, each with its own browser${good < runs ? ": " + last(burst.find((b, i) => b.out !== "GOT " + (i + 10))) : ""}`);

    r = await start({ CHROME: script("dies", "echo no display >&2\nexit 7") });
    check(r.code === 1 && /^ERR Chrome quit .*7/.test(r.out) && r.out.includes("no display"), `(d) Chrome quits: ${last(r)}`);
    r = await start({ CHROME: script("mute", "exec sleep 60"), CHROME_START_MS: "1500" });
    check(r.code === 1 && /^ERR Chrome did not open its debugging port within 1.5 s/.test(r.out), `(d) Chrome never answers: ${last(r)}`);
    r = await start({ CHROME: path.join(tmp, "absent") });
    check(r.code === 1 && /^ERR Chrome could not be started/.test(r.out), `(d) no Chrome: ${last(r)}`);

    const left = fs.readdirSync(tmp).filter(d => d.startsWith("run-")).flatMap(d => fs.readdirSync(path.join(tmp, d)).filter(n => n.startsWith("bb-chrome-")));
    const procs = execFileSync("ps", ["-axo", "command="], { encoding: "utf8", maxBuffer: 1 << 26 }).split("\n").filter(l => l.includes("--user-data-dir=" + tmp));
    check(!left.length && !procs.length, `(e) nothing left behind (${left.length} profiles, ${procs.length} processes)`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  console.log(fails ? `chrome start: ${fails} failure(s)` : "chrome start: all checks passed");
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
