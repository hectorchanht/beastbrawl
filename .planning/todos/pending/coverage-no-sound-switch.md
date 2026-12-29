---
created: 2026-12-28
class: gap
severity: low
source: .planning/audits/coverage-2026-12-28.md (gap 4)
repo: hectorchanht/beastbrawl
---

# The game has sounds and no way to turn them off

`beep()` in `index.html` plays on recruit, deploy, FIGHT and more. The settings sheet is mounted with the language section only, although the
comment above it says language, sound and redeem code live there. The shared settings lib already supports a `sound` section.

## Done when

A sound switch sits in the settings sheet, its state survives a reload, and `tests/presentation.cjs` (b) checks that no sound starts while it is off.
