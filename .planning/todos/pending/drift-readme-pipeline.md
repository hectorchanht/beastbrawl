---
created: 2026-12-28
class: drift
severity: medium
source: .planning/audits/drift-2026-12-28.md (finding 3)
repo: hectorchanht/beastbrawl
---

# Correct the release steps in the README

README.md and README.en.md lines 9-14 name `gh-push-dist.py` and a Python environment that are not on this machine. Check whether another host still uses the script before removing it.

Corrected in the second pass: the 2026-11-30 baseline commit does exist (`e6cb27b`); the first pass read a shallow clone.

## Done when

Both READMEs describe the release route really in use, and the baseline line names its commit, `e6cb27b`.
