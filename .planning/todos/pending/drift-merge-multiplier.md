---
created: 2026-12-28
class: drift
severity: low
source: .planning/audits/drift-2026-12-28.md (finding 6)
repo: hectorchanht/beastbrawl
---

# Show the right multiplier for a 3-star merge

`scaled()` gives ×1.8 at 2 stars and ×3 at 3 stars, so the second merge is ×1.67, yet the toast (`index.html:541`) and the guide say ×1.8 in all four languages. Decide whether the text or the number is wrong; changing the number changes balance.

## Done when

Toast and guide match `scaled()` for both merges in zh, en, ja and ko.
