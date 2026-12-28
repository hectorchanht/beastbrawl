---
created: 2026-12-28
class: drift
severity: low
source: .planning/audits/drift-2026-12-28.md (finding 8)
repo: hectorchanht/beastbrawl
---

# Remove dead CSS, strings and the data-i loop

The unused names are in finding 8. Search again for each before removing it: some class names are built in script (`fx-*`, `el-*` are in use).

## Done when

The names are gone and all tests pass.
