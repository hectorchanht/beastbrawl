// Public gate: what functions/_middleware.js answers for each path. A mistake here publishes the repo's own files, or takes the game down.
// Runs the real function on the real _routes.json with a stand-in for Pages. No deps: node tests/public-gate.test.mjs [--root <dir>]
// The shared dawn-publish workflow asks the live site the same after a push; this one answers before it.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const at = process.argv.indexOf("--root");
const root = at > 0 ? resolve(process.argv[at + 1]) : join(dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok   " : "FAIL ") + msg); if (!cond) fails++; };
const read = f => readFileSync(join(root, f), "utf8");

// Pages bundles the two JSON imports; plain Node needs them written in.
const source = read("functions/_middleware.js").replace(/^import (\w+) from '\.\.\/([\w.-]+\.json)';$/gm, (m, name, file) => `const ${name} = ${read(file)};`);
if (/^import /m.test(source)) { console.error("FAIL harness: an import in _middleware.js was not written in"); process.exit(1); }
const { onRequest } = await import("data:text/javascript," + encodeURIComponent(source));

const site = "https://beastbrawl.dawnstudio.app";
async function ask(path, method = "GET") {
  const assets = [];
  const res = await onRequest({
    request: new Request(site + path, { method }),
    env: { ASSETS: { fetch: async u => { assets.push(new URL(u).pathname); return new Response("NOT FOUND PAGE"); } } },
    next: async () => new Response("SITE FILE"),
  });
  return { status: res.status, body: await res.text(), headers: res.headers, assets };
}

const { exclude } = JSON.parse(read("_routes.json"));
for (const p of exclude) {
  const r = await ask(p);
  ok(r.status === 200 && r.body === "SITE FILE", `public: ${p} is served`);
  if (!["/", "/404"].includes(p)) ok(existsSync(join(root, p)), `public: ${p} exists in the repo`);
}
for (const p of ["/index.html", "/?utm_source=x", "/og.png?v=2"]) ok((await ask(p)).status === 200, `public: ${p} is served`);

const hidden = ["/README.md", "/AGENTS.md", "/CLAUDE.md", "/_routes.json", "/dawn-publish.json", "/functions/_middleware.js", "/tests/game-logic.cjs", "/tests/package.json",
  "/.planning/rulings.md", "/.github/workflows/dawn-publish.yml", "/.claude/skills/chrome-test-harness/SKILL.md", "/docs/skills-index.md", "/tools/make-icons.sh",
  "/nope", "/og.png.bak", "/x/og.png", "/OG.PNG", "/logo", "/tests/../README.md", "/%2e%2e/README.md", "/README%2Emd", "//README.md", "/README.md?/og.png"];
for (const p of hidden) {
  const r = await ask(p);
  ok(r.status === 404 && r.body === "NOT FOUND PAGE" && r.assets.join() === "/404", `hidden: ${p} answers 404 with the not-found page (${r.status}, asked for ${r.assets})`);
}
const head = await ask("/README.md", "HEAD");
ok(head.status === 404 && head.body === "", "hidden: HEAD answers 404 with no body");
const h = (await ask("/README.md")).headers;
ok(h.get("cache-control") === "no-store" && h.get("x-content-type-options") === "nosniff" && /^text\/html/.test(h.get("content-type")), "hidden: the 404 is HTML, not cached, not sniffed");

if (fails) { console.error(`public gate: ${fails} failure(s)`); process.exit(1); }
console.log("public gate: all checks passed");
