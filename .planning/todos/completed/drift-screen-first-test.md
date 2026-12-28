---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 2)
repo: hectorchanht/beastbrawl
---

# Make screen-first.mjs run on a clean checkout

It needs Playwright, while AGENTS.md says the tests need no install, and no document mentions it. Port it to `tests/cdp.cjs` like the other browser tests, or document the install. Its control budget is full (22 of 22).

## Done when

It runs from a clean checkout with the documented command, README (both languages) and AGENTS.md list it, and CI runs it.

Closed 2026-12-28 by the second coverage pass. The CI part is carried by `drift-ci-runs-all-tests`.
