---
created: 2026-12-28
class: drift
severity: low
source: .planning/audits/drift-2026-12-28.md (finding 14)
repo: hectorchanht/beastbrawl
---

# Keep replay speed and its button in step

After ×2 is chosen, the next fight's button still says ×2, but `startBattle()` always calls `replayFX(1)`, so it plays at normal speed. `game-logic.cjs` prints this as KNOWN.

## Done when

The next fight plays at the speed the button shows, and the KNOWN line is a `check()`.
