---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 4)
repo: hectorchanht/beastbrawl
---

# Do not let Google Fonts hold up the game

The stylesheet at `index.html:13` blocks the game script: held for 6 s, the board appeared after 6.0 s. Load it without blocking, or self-host the fonts (new files must go on the `_routes.json` allowlist).

## Done when

A test holds the font request for several seconds and the board still appears within about a second.

`tests/presentation.cjs` (e) has that test as a `knownBug()`: once the fix is in, it fails until the line is made a `check()`.
