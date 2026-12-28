---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 5)
repo: hectorchanht/beastbrawl
---

# Honour reduced motion in battle

The rule at `index.html:216` covers only idle effects. Lunges, particles, hit flashes and bounces still play. Keep health bars, damage numbers and the log readable. The replay sets animations inline, so a plain CSS rule needs `!important` or the script must check the setting.

## Done when

With reduced motion on, a test finds no lunge, particle, flash or bounce animation in battle, and the result still appears.

`tests/presentation.cjs` (d) has that test as a `knownBug()`: once the fix is in, it fails until the line is made a `check()`.
