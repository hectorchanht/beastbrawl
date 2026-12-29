// Series name gate (Hector 2026-11-30, commit c8e1f05): the series name comes first, the game name after,
// everywhere the game is named to the outside. Pure fs checks, no deps: node tests/series-name.test.mjs [--root <dir>]
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const at = process.argv.indexOf("--root");
const root = at > 0 ? resolve(process.argv[at + 1]) : join(dirname(fileURLToPath(import.meta.url)), "..");
const NAME = "JadeFall 系列 — 獸鬥 Beastbrawl";
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok   " : "FAIL ") + msg); if (!cond) fails++; };
// Every match must be right, and there must be exactly one: a second <title> or og:title is a regression too.
const only = (found, label) => ok(found.length === 1 && found[0] === NAME, `${label} is "${NAME}"` + (found.length === 1 && found[0] === NAME ? "" : ` (got ${JSON.stringify(found)})`));

const html = readFileSync(join(root, "index.html"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
only([...html.matchAll(/<title>([^<]*)<\/title>/g)].map(m => m[1].trim()), "<title>");
const metas = [...html.matchAll(/<meta\s[^>]*>/g)].map(([tag]) =>
  Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(m => [m[1], m[2] ?? m[3]])));
for (const key of ["og:title", "twitter:title"])
  only(metas.filter(m => (m.property ?? m.name) === key).map(m => m.content), key);

const manifest = JSON.parse(readFileSync(join(root, "manifest.webmanifest"), "utf8"));
only([manifest.name], "manifest name");
ok(/^JadeFall 系列/.test(manifest.description ?? ""), "manifest description starts with the series name");

for (const file of ["README.md", "README.en.md"]) {
  const intro = readFileSync(join(root, file), "utf8").split(/^## /m)[0];
  ok(/^\*\*JadeFall series\b/m.test(intro) && intro.includes(`\`${NAME}\``), `${file} opens with the JadeFall series label and the full name`);
}
if (fails) { console.error(`series name gate: ${fails} failure(s)`); process.exit(1); }
console.log("series name gate: all checks passed");
