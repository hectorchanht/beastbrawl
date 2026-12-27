// Circle-crop gate: a launcher cuts app icons into a circle, so every claw tip must stay inside it.
// Pure fs + zlib, no deps: node tests/icon-crop.test.mjs   (rebuild the icons: tools/make-icons.sh)
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
const root = new URL("../", import.meta.url);
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? "ok   " : "FAIL ") + msg); if (!cond) fails++; };

// 8-bit RGB, not interlaced: the format of every icon here. Anything else (alpha too) fails the gate.
function pixels(file) {
  const b = readFileSync(new URL(file, root)), idat = [];
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  if (b[24] !== 8 || b[25] !== 2 || b[28] !== 0) throw new Error(`${file}: not an opaque 8-bit RGB PNG`);
  for (let p = 8; p < b.length;) {
    const n = b.readUInt32BE(p);
    if (b.toString("latin1", p + 4, p + 8) === "IDAT") idat.push(b.subarray(p + 8, p + 8 + n));
    p += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(idat)), row = w * 3, px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const o = y * row + i, a = i > 2 ? px[o - 3] : 0, up = y ? px[o - row] : 0, c = i > 2 && y ? px[o - row - 3] : 0;
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
      px[o] = raw[y * (row + 1) + 1 + i] + [0, a, up, (a + up) >> 1, paeth][filter];
    }
  }
  return { w, h, px };
}

// limit = farthest claw pixel from the centre / width: 46% (inscribed circle less padding), 40% maskable (W3C safe zone)
for (const [file, limit] of [["apple-touch-icon.png", 0.46], ["icon-192.png", 0.46], ["icon-512.png", 0.46], ["icon-512-maskable.png", 0.4]]) {
  const { w, h, px } = pixels(file);
  let reach = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, edge = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 3, v = Math.max(px[o], px[o + 1], px[o + 2]);
    if (!x || !y || x === w - 1 || y === h - 1) edge = Math.max(edge, v);
    if (v <= 24) continue;
    reach = Math.max(reach, Math.hypot(x - (w - 1) / 2, y - (h - 1) / 2) / w);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const size = Math.max(x1 - x0 + 1, y1 - y0 + 1) / w, pc = v => (v * 100).toFixed(1) + "%";
  ok(edge <= 8, `${file}: black to the edge (brightest edge value ${edge})`);
  ok(reach <= limit, `${file}: claws reach ${pc(reach)} from the centre, limit ${pc(limit)}`);
  ok(size >= 0.5 && size <= 0.82, `${file}: claws fill ${pc(size)}, wanted 50-82%`);
}
if (fails) { console.error(`icon crop gate: ${fails} failure(s)`); process.exit(1); }
console.log("icon crop gate: all checks passed");
