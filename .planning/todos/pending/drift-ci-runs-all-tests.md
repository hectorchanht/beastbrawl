---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 1)
repo: hectorchanht/beastbrawl
---

# Run every test in CI

Only favicon, icon-crop and cdp-start run in a workflow. Add indexing, icon-law, buttons, popups, focus-lock, game-logic, player-path, presentation and screen-first; `harness.yml` already shows how to pass `CHROME`. None of them needs an install. (Updated 2026-12-28, second coverage pass.)

## Done when

A push runs all nine, and a deliberately broken rule on a branch turns the run red.
