---
created: 2026-12-28
class: drift
severity: low
source: .planning/audits/drift-2026-12-28.md (finding 7)
repo: hectorchanht/beastbrawl
---

# Bring the settings-sheet buttons up to 44px

Language buttons are 40x36 and Redeem is 47x32, with their own paint (`index.html:42`, `index.html:743`). The redeem box is shared Dawn canon, so check whether its fix belongs in the shared source.

## Done when

Both are at least 44px and wear `.btn`, or the README lists them as exceptions; `buttons.cjs` checks them.
