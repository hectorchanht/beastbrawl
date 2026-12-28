---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 13)
repo: hectorchanht/beastbrawl
---

# Block the board controls while a battle is open

`state.battling` is only ever set to `false` (`index.html:367`, `:691`), so its two guards never fire: FIGHT stays enabled (`:485`) and the difficulty button still changes the tier (`:497`) behind the battle overlay. With the lock off, Enter on the still-focused FIGHT button starts and pays another fight. `game-logic.cjs` prints this as KNOWN.

## Done when

During a battle FIGHT is disabled, the difficulty cannot change, Enter pays nothing, and the KNOWN line in `game-logic.cjs` is a `check()`.
