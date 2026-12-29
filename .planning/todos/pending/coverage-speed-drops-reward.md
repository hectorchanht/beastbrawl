---
created: 2026-12-28
class: bug
severity: low
source: .planning/audits/coverage-2026-12-28.md (third pass)
repo: hectorchanht/beastbrawl
---

# Pressing the speed button during a replay loses the reward line

`startBattle()` in `index.html` adds the "+40 jade" line to the log after `replayFX(1)`. The speed button calls `replayFX()` again, which
empties the log and does not put that line back. The reward chips are also not re-timed: they keep the normal-speed delay, so at ×2 the result
shows at 45% of the time and the chips only at 100%. The jade itself is paid correctly.

## Done when

`tests/feedback.cjs` (b) has this as a `check()` instead of a `knownBug()`, and it passes.
