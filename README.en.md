# Beastbrawl

**[繁體中文](README.md) | [English](README.en.md)**

**JadeFall series (玉降系列)** — Beastbrawl is one entry in the JadeFall series (series name first, game name after: `JadeFall 系列 — 獸鬥 Beastbrawl`). Shared canon, core monsters/elements, art bible and pixel-fx live at series level, not in this repo.

Live site files for https://beastbrawl.dawnstudio.app/ — this repo is the deploy source.

**Pipeline (since 2026-11-30, G1):** Cloudflare Pages is git-connected to this repo; every push to `main` auto-deploys. To ship a new build: export the artifact, write the files into the local dist mirror, then push with

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py beastbrawl <dist-dir> "<message>"

Do NOT direct-upload this project (pages-deploy-dir.py is rejected on git-connected projects).
Baseline commit = byte-identical snapshot of the live site on 2026-11-30.

## Icon law (canon conv-1771)

Default surfaces (formation board + shop, toasts, battle, result) show **icon + number only**. Words live in `aria-label` and in the detail sheets: tap the synergy row for the guide, the foes for "next foes", a recruit card for its card, pick a beast and tap the "i" beside the bench (or long-press it) for its radar.

- Shapes come only from the shared Dawn Glyph Lib (`dawnstudio.app/lib/dawn-glyph/v1`, `glyph(id, size)` in index.html). A missing shape is added to the lib first, never drawn here. If the lib is blocked, `glyph()` shows the word and logs an error.
- Element = badge at the icon's top-left corner. Rarity = card frame (`data-rarity`: line style and colour). Currency = the jade ring, never a diamond. Price sits at the row end.
- `say(el, html, label)` writes an icon and its words together; use it for anything new on the board.

## Buttons (canon conv-676 / conv-677)

One source: `.btn` in index.html, with the variants `primary`, `buy`, `round`, `wide`, `icon`, `danger`. A new button wears these and never paints itself. Board pieces (slot, bench chip, recruit tile, synergy row, foes, difficulty) are components of their own. Every hidden gesture has a visible control: the bench long-press has `#benchInfo`, a recruit card's long-press has the radar button on its card.

## Tests (seams that fail if broken)

    node tests/icon-law.cjs [url]       # icon law at 320x640 in zh / en / ja / ko; --shots <dir> saves every surface
    node tests/buttons.cjs [url]        # one .btn source, visible edge, 44px, long-press twin; 320x640, dark + light
    node tests/popups.cjs [url]         # card and sheets close on an outside press, not on a drag; the result waits for its button; 320x640
    node tests/first-fight.cjs [url]    # before the first fight only difficulty, board, bench and FIGHT show; shop and synergy row come back after it; the guide draws the counter ring; 360x740
    node tests/game-logic.cjs           # rules, economy and save: prices, merge, bonuses, battle numbers, rewards, broken saves; a KNOWN line = open bug
    node tests/player-path.cjs          # buttons wired to the rules: recruit, deploy, merge, fight, reload, language; still playable with storage or the settings lib blocked
    node tests/presentation.cjs         # replay, sound, sheet language, reduced motion, slow fonts: what is seen and heard matches the rules; a KNOWN line = open bug
    node tests/screen-first.mjs         # first screen at 360x740: one gear, no more than 22 controls; language and redeem code work inside it; --url <url> for live
    node tests/indexing.test.mjs        # canonical, robots, sitemap, social preview tags and og.png
    node tests/focus-lock.cjs [url]     # default: local static server on this folder; pass https://beastbrawl.dawnstudio.app/ for live
    node tests/cdp-start.cjs           # Chrome start-up: Chrome picks its port, a slow or failed start says why; also runs in CI
    node tests/series-name.test.mjs     # series name first, game name after: title, og/twitter, manifest, READMEs; also runs in CI

`tests/cdp.cjs` is the shared Chrome harness. `focus-lock.cjs`: headless Chrome over CDP at 390x844 and 360x740, zero npm deps. Pins GAME FOCUS LOCK (Hector 2026-11-21) and the difficulty doctrine:
(i) top-corner lock toggle (>=44px hit, >=22px icon) whose icon swaps per tap; (ii) while locked nothing scrolls/shifts and nothing pops over the arena (control: unlocked, the log does scroll);
(iii) a round start (FIGHT) locks; round end releases; (iv) 地獄 changes enemy 攻 x1.7, 氣血 x1.8, 速 x1.25 and win jade x1.5, on screen and in the sim, and persists.
Difficulty numbers live in one table: `DIFFS` in index.html (凡境 / 凶境 / 地獄).

## Save and starter pack

Progress is kept in `beastbrawl.save` (shared Dawn Save, plus `.bak` and `.corrupt`); the old key `shoudou-save-v1` is read once and never changed. The starter pack is the shared Dawn Pack, in the ⚙ sheet after the first fight and recruit. `tests/game-logic.cjs` (a) and (g) pin it: old progress kept, a damaged save recovered, printed = given, sold once.
