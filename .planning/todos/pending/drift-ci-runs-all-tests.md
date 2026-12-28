---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 1)
repo: hectorchanht/beastbrawl
---

# Run every test in CI

Only favicon, icon-crop and cdp-start run in a workflow. Add indexing, icon-law, buttons, popups and focus-lock; `harness.yml` already shows how to pass `CHROME`. screen-first follows in `drift-screen-first-test`.

## Done when

A push runs all five, and a deliberately broken rule on a branch turns the run red.
