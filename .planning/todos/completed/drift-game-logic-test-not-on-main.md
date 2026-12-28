---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 11)
repo: hectorchanht/beastbrawl
---

# Get tests/game-logic.cjs onto GitHub main and into the docs

Commit `ec022ba` (2026-12-26) pins save, economy, merge, team numbers and fight rules (56 checks). It was merged into local `main` of `~/repos/beastbrawl-icon-law` and pushed as `worktree-coverage-burn`, but never reached `origin/main`, which moved on 8 commits. The second pass merged both lines; what is left is pushing `main` (a push deploys, though this test is not a published file). README (both languages) and AGENTS.md do not list the test.

## Done when

`git ls-tree origin/main tests/game-logic.cjs` prints the file, both READMEs and AGENTS.md list it, and `drift-ci-runs-all-tests` includes it.

Closed 2026-12-28 by the second coverage pass. The CI part is carried by `drift-ci-runs-all-tests`.
