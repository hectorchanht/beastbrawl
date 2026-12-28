---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 3)
repo: hectorchanht/beastbrawl
---

# Correct the release steps in the README

README.md and README.en.md lines 9-14 name `gh-push-dist.py` and a Python environment that are not on this machine, and a 2026-11-30 baseline commit that is not in history. Check whether another host still uses the script before removing it.

## Done when

Both READMEs describe the release route really in use, and the baseline line is gone or true.
