---
created: 2026-12-29
class: bug
severity: low
source: .planning/audits/coverage-2026-12-29.md
repo: hectorchanht/beastbrawl
---

# Beast lines promise things the numbers and rules do not do

The one-line texts in `BEASTS` (`index.html`), shown on the recruit card and the beast sheet, against the stats and `simulate()`:

- neko: "the fastest paws in the roster". Its speed is 78; tengu has 85.
- oni: "the thickest hide". Its hp stat is 92 and defence 80; genbu has 95 and 92.
- neko "hunts the back row", and houou's arts "burn through whole rows". Every attack hits one target, the living foe in the lowest slot.
- kirin: "the whole team shares its luck". No rule reads a teammate's luck.
- The stat 術 (arts) is on the radar and the card, and no rule reads it.

Choose per line: change the text (4 languages), or change the stat or rule.

## Done when

The lines are true, and the `knownBug()` in `tests/readouts.cjs` (a), which checks the first two, is a `check()`.
