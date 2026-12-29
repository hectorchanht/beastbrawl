// Publish gate: the site's own function (functions/_middleware.js) keeps repo-only files private and lets the game through.
//   node tests/publish-gate.test.mjs [--root <dir>]      --root judges another copy of the site (a broken one must fail)
// dawn-publish.yml asks the deployed site the same after a push; this answers before one, offline. No Chrome, no deps.
// Fails if broken:
//  (a) a file of this repo that is not site content is handed over instead of answered with 404;
//  (b) a file the page or the manifest asks for is refused;
//  (c) the 404 answer is not the site's own page, can be cached, or carries a body on HEAD.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import cdp from "./cdp.cjs";
const { check, eq, done } = cdp.reporter();
const at = process.argv.indexOf("--root");
const root = at > 0 ? resolve(process.argv[at + 1]) : join(dirname(fileURLToPath(import.meta.url)), "..");
const read = p => readFileSync(join(root, p), "utf8");
const SITE = "https://beastbrawl.dawnstudio.app";

// Cloudflare bundles the two JSON imports; plain Node refuses them, so they are put in place here. The rest runs as written.
const source = read("functions/_middleware.js").replace(/^import (\w+) from '\.\.\/([\w.-]+\.json)';$/gm, (_, name, file) => `const ${name} = ${read(file)};`);
const { onRequest } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));

async function ask(path, method = "GET") {
  let served = false, page = null;
  const res = await onRequest({
    request: new Request(SITE + path, { method }),
    env: { ASSETS: { fetch: async u => { page = new URL(u).pathname; return new Response("own 404 page"); } } },
    next: async () => { served = true; return new Response("the file"); },
  });
  return { served, page, status: res.status, body: await res.text(), headers: res.headers };
}

// (a) written by hand, not read from the allowlist: what may be public. Everything else in the repo is private.
const SITE_FILES = /^(index\.html|404\.html|favicon\.ico|favicon-\d+\.png|icon-[\w-]+\.png|apple-touch-icon\.png|logo\.png|og\.png|manifest\.webmanifest|robots\.txt|sitemap\.xml)$/;
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => relative(root, join(e.parentPath, e.name)))
  .filter(f => !/^(\.git|\.claude\/worktrees|\.codegraph)(\/|$)/.test(f) && !f.includes("node_modules/"));
const repoOnly = files.filter(f => !SITE_FILES.test(f));
const leaked = [];
for (const f of repoOnly) for (const p of ["/" + f, "/" + f.replace(/\.\w+$/, ""), "/" + f + "/"]) { const r = await ask(encodeURI(p)); if (r.served || r.status !== 404) leaked.push(p); }
check(repoOnly.length > 20 && !leaked.length, `(a) ${repoOnly.length} repo-only files answer 404, with and without extension ${leaked.join(" ")}`);
for (const p of ["/functions/_middleware.js", "/_routes.json", "/dawn-publish.json", "/README.md", "/.planning/rulings.md", "/.git/config", "/.env", "/nope", "/index.html.bak"]) eq((await ask(p)).status, 404, `(a) ${p} answers 404`);
for (const p of ["/README%2Emd", "//README.md", "/icons/../README.md", "/README.md?x=/og.png", "/og.png/../AGENTS.md"]) eq((await ask(p)).served, false, `(a) ${p} is no way round`);

// (b)
const asked = new Set(["/", "/index.html", "/robots.txt", "/sitemap.xml", "/manifest.webmanifest"]);
for (const m of read("index.html").matchAll(/(?:href|src|content)="(?:https:\/\/beastbrawl\.dawnstudio\.app)?(\/[\w.-]+\.\w+)"/g)) asked.add(m[1]);
for (const i of JSON.parse(read("manifest.webmanifest")).icons) asked.add(i.src);
const refused = [];
for (const p of asked) if (!(await ask(p)).served) refused.push(p);
check(asked.size >= 10 && !refused.length, `(b) ${asked.size} addresses the page, manifest and crawlers ask for are served ${refused.join(" ")}`);
eq((await ask("/?from=chat")).served, true, "(b) a link with a query still opens the game");

// (c)
const get = await ask("/nope"), head = await ask("/nope", "HEAD");
eq([get.page, get.body], ["/404", "own 404 page"], "(c) a missing address shows the site's own 404 page");
eq([get.headers.get("cache-control"), get.headers.get("content-type"), get.headers.get("x-content-type-options")], ["no-store", "text/html; charset=utf-8", "nosniff"], "(c) the 404 is not cached and is typed as HTML");
eq([head.status, head.body], [404, ""], "(c) HEAD gets the 404 without a body");
check(/<meta name="robots" content="noindex">/.test(read("404.html")) && /<a href="\/">/.test(read("404.html")), "(c) the 404 page stays out of search and links back to the game");
done("publish gate holds");
