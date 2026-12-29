# Rulings and their guards

One line per ruling by Hector: what was decided, and the test or written rule that fails or speaks up when it is broken.

- **JadeFall series name first** (2026-11-30, commit c8e1f05): `JadeFall 系列 — 獸鬥 Beastbrawl` in the title, og/twitter titles, manifest name, manifest description (series name first) and both READMEs. Guard: `tests/series-name.test.mjs`, run by `.github/workflows/series-name.yml` on every push and pull request. Proved 2026-12-28: the old wording put back in any one of the seven places, or `og:title` removed, turns it red (`--root <copy>` runs it on a broken copy).
