---
created: 2026-12-28
class: drift
severity: low
source: .planning/audits/drift-2026-12-28.md (finding 9)
repo: hectorchanht/beastbrawl
---

# Move the repeated test set-up into one place

Three clones, 21 lines. Put the shared argument parsing, `check` and `--shots` set-up of the browser tests in `tests/cdp.cjs`; give the two `.test.mjs` files a small shared module.

## Done when

`node ~/agent-board/tools/dup-sweep/sweep.js repo .` reports 0 clones and all tests pass.
