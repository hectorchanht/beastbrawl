# Commands

- Tests are plain Node scripts, no install: `node tests/icon-law.cjs`, `node tests/buttons.cjs`, `node tests/popups.cjs`,
  `node tests/focus-lock.cjs`, `node tests/cdp-start.cjs`,
  `node tests/game-logic.cjs`, `node tests/player-path.cjs`, `node tests/presentation.cjs`, `node tests/screen-first.mjs`,
  `node tests/indexing.test.mjs`, `node tests/series-name.test.mjs`,
  `node tests/readouts.cjs`, `node tests/public-gate.test.mjs`. The README says what each one guards.

# Gotchas

- A push to `main` deploys https://beastbrawl.dawnstudio.app.
- Only paths under `exclude` in `_routes.json` and `functions` in `dawn-publish.json` are public. Any other file answers 404;
  the `dawn-publish` workflow checks it.

# Skills

`docs/skills-index.md` lists every skill and when to use it. It is generated: after adding a skill or runbook, run
`node ~/agent-board/tools/portable-lint/lint.js index .`
