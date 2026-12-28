---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 12)
repo: hectorchanht/beastbrawl
---

# Translate the beast sheet fully in en, ja and ko

Three causes, all seen in a browser on the 陸吾 sheet:

1. `tribes` in ja and ko is keyed `神獣` / `凶獣`, but the beasts carry `神獸` / `凶獸`, so `trN()` falls back to the Chinese word (ko shows 神獸, not 신수).
2. `AXES` is one Chinese list, used by the radar and the stat grid in every language (en shows 攻66 守70).
3. en sets `grade:''`, and `T()` uses `||`, so the empty string falls back to zh: "Silver級".

## Done when

A test opens the sheet of a 神獸 and a 凶獸 beast in en and ko and finds no Chinese character, and in ja finds 神獣 / 凶獣.

`tests/presentation.cjs` (c) has that test as a `knownBug()`: once the fix is in, it fails until the line is made a `check()`.
