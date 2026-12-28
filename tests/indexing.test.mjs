// Indexing gate: canonical + robots + sitemap must stay crawlable, and a shared link must show its card.
// Pure fs checks, no deps: node tests/indexing.test.mjs
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok   " : "FAIL ") + msg); if (!cond) fails++; };
const html = readFileSync(join(root, "index.html"), "utf8");
ok(html.includes('<link rel="canonical" href="https://beastbrawl.dawnstudio.app/"'), "canonical is https://beastbrawl.dawnstudio.app/");
const robots = readFileSync(join(root, "robots.txt"), "utf8");
ok(/^User-agent: \*$/m.test(robots) && /^Allow: \/$/m.test(robots), "robots allows crawling");
ok(robots.includes("Sitemap: https://beastbrawl.dawnstudio.app/sitemap.xml"), "robots lists sitemap");
const sitemap = readFileSync(join(root, "sitemap.xml"), "utf8");
ok(sitemap.includes("<loc>https://beastbrawl.dawnstudio.app/</loc>"), "sitemap lists canonical URL");
// Social preview: a missing tag, or an image that is gone or not the stated size, gives a bare link in chats.
const meta = k => (html.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)"`)) || [])[1] || "";
for (const k of ["description", "og:title", "og:description", "twitter:title", "twitter:description"]) ok(meta(k).length > 0, `${k} is set`);
ok(meta("og:url") === "https://beastbrawl.dawnstudio.app/", "og:url is the canonical URL");
ok(meta("twitter:card") === "summary_large_image", "twitter card shows the large image");
const site = "https://beastbrawl.dawnstudio.app/";
for (const k of ["og:image", "twitter:image"]) {
  const file = join(root, meta(k).replace(site, ""));
  const png = meta(k).startsWith(site) && existsSync(file) ? readFileSync(file) : null;
  const size = png && png.toString("hex", 0, 8) === "89504e470d0a1a0a" ? `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}` : "no PNG";
  ok(size === "1200x630" && size === `${meta("og:image:width")}x${meta("og:image:height")}`, `${k} is a PNG in this repo, 1200x630 as stated (${size})`);
}
const open = JSON.parse(readFileSync(join(root, "_routes.json"), "utf8")).exclude;
for (const p of ["/", "/robots.txt", "/sitemap.xml", "/og.png"]) ok(open.includes(p), `${p} is on the public allowlist`);
if (fails) { console.error(`indexing gate: ${fails} failure(s)`); process.exit(1); }
console.log("indexing gate: all checks passed");
