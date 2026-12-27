---
name: chrome-test-harness
description: How this repo's browser tests start Chrome (tests/cdp.cjs) and how to prove a change to that start-up. Use when a test stops before the page opens, or before editing withChrome / startChrome.
symptoms: Cannot read properties of undefined (reading 'find') in cdp.cjs; test stops before the page opens; Chrome did not open its debugging port; flaky popups.cjs or focus-lock.cjs on a loaded host
---

Chrome picks its own port (`--remote-debugging-port=0`) and writes it to `DevToolsActivePort` in the profile; `startChrome`
reads it there. Never guess a port: a taken one lets Chrome run without a debugger, and a shared one lets two tests drive the same browser.

1. Read the error: `Chrome could not be started` (path, set `CHROME`), `Chrome quit while starting` (its last stderr lines follow),
   `did not open its debugging port within N s` (raise `CHROME_START_MS`, default 60000, only if the host is really that slow).
2. After a change: `node tests/cdp-start.cjs`. It takes about 20 s and needs port 9300 free.
3. Prove the test still bites: `git show 939b071:tests/cdp.cjs > <temp>/old.cjs`, then `node tests/cdp-start.cjs --harness <temp>/old.cjs` must fail.
4. Then one page test: `node tests/popups.cjs`.
