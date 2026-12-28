---
created: 2026-12-28
class: drift
severity: low
source: .planning/audits/drift-2026-12-28.md (finding 10)
repo: hectorchanht/beastbrawl
---

# Add structured data to the game page

The page has title, description, canonical URL and social preview but no JSON-LD. Reuse the wording of the existing description.

## Done when

The page carries valid JSON-LD for the game, and `tests/indexing.test.mjs` checks it.
