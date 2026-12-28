---
created: 2026-12-28
class: drift
severity: low
source: .planning/audits/drift-2026-12-28.md (finding 15)
repo: hectorchanht/beastbrawl
---

# Decide whether a reload may deal a free shop

The shop is not in the save and `rollShop()` runs on every load (`index.html:735`), so a reload does for free what refresh charges 5 jade for. `game-logic.cjs` prints this as KNOWN. This is an economy decision: save the shop, or accept it.

## Done when

The shop survives a reload and the KNOWN line is a `check()`, or the free deal is written down as intended and the KNOWN line is removed.
