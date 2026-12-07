# Beastbrawl

**JadeFall series (玉降系列)** — Beastbrawl is one entry in the JadeFall series (series name first, game name after: `JadeFall 系列 — 獸鬥 Beastbrawl`). Shared canon, core monsters/elements, art bible and pixel-fx live at series level, not in this repo.

Live site files for https://beastbrawl.dawnstudio.app/ — this repo is the deploy source.

**Pipeline (since 2026-11-30, G1):** Cloudflare Pages is git-connected to this repo; every push to `main` auto-deploys. To ship a new build: export the artifact, write the files into the local dist mirror, then push with

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py beastbrawl <dist-dir> "<message>"

Do NOT direct-upload this project (pages-deploy-dir.py is rejected on git-connected projects).
Baseline commit = byte-identical snapshot of the live site on 2026-11-30.

## Tests (seams that fail if broken)

    node tests/focus-lock.cjs [url]     # default: local static server on this folder; pass https://beastbrawl.dawnstudio.app/ for live

Headless Chrome over CDP at 390x844 and 360x740, zero npm deps. Pins GAME FOCUS LOCK (Hector 2026-11-21) and the difficulty doctrine:
(i) top-corner lock toggle (>=44px hit, >=22px icon) whose icon swaps per tap; (ii) while locked nothing scrolls/shifts and nothing pops over the arena (control: unlocked, the log does scroll);
(iii) a round start (FIGHT) locks; round end releases; (iv) 地獄 changes enemy 攻 x1.7, 氣血 x1.8, 速 x1.25 and win jade x1.5, on screen and in the sim, and persists.
Difficulty numbers live in one table: `DIFFS` in index.html (凡境 / 凶境 / 地獄).
