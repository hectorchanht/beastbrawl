---
created: 2026-12-28
class: bug
severity: medium
source: .planning/audits/coverage-2026-12-28.md (gap 1)
repo: hectorchanht/beastbrawl
---

# A merged-away beast can still be deployed, and the board stops drawing

`confirmMerge` (`index.html:533`) removes the three beasts but leaves `state.selected` pointing at one of them.

1. Own two equal beasts and pick one on the bench.
2. Recruit the third, then press a copy to merge. The coach now says to press an empty slot.
3. Press an empty slot: the missing beast is saved into the formation, `render` throws
   `Cannot read properties of undefined (reading 'id')`, and only 4 of 9 slots are drawn. A reload repairs it.

Clearing `state.selected` in `confirmMerge` cured it in a trial copy (not applied).

## Done when

`tests/player-path.cjs` has this as a `check()` instead of a `knownBug()`, and it passes.
