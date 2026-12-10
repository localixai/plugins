# Changelog

What changes in test-anything, newest first, in the words of the person who uses it. A change adds
its line under "Unreleased" in the same commit; `scripts/release.mjs` at the hub's root turns that
section into the version it releases.

## Unreleased

- Tester personas (first-time, power-user, careless, edge-states, phone, keyboard) explore a web
  app in Chromium, or a macOS app in a twin, and report bugs with a screenshot, a short clip and
  the steps. `edge-states` tries empty, zero, very long and duplicate values, backs out of what it
  starts, submits twice and reloads mid-task.
- Every run on a web app ends with the phone pass: the recorded flows walked again at 390×844
  with no model, the detectors looking at each screen (`--no-phone-pass` skips it).
- A persona's report of something a detector found joins that finding in the report, marked
  "also detected".
- `--color-scheme dark|light|no-preference` on `run` and `replay`: the scheme the browser asks the
  app for, recorded in each flow so replay uses the same. With none named, the app shows its own
  default (before, the browser asked for light). Both fixtures have a dark theme.
- Seven detectors need no model and run during every exploration and replay: console errors,
  failed requests, links to missing pages, sideways overflow, controls with no name, images with
  no alt text, and loading that never ends.
- Every session is recorded as a flow of steps found by role and accessible name;
  `test-anything replay` runs the flows again with no model, deterministic on the same build.
- Randomness and the clock are fixed in recording and replay alike, so ids, order and dates match.
- One offline HTML report with the findings by severity and by source, and the replay command.
- A Claude Code plugin in the `localix-lab` marketplace: the MCP server, the `test` skill and the
  `test-anything` command the skill runs, with nothing to install by hand. The first start
  fetches Playwright once into the plugin's data folder; the first page opened, Chromium.
- MCP tools an agent composes in any order: `open`, `snapshot`, `screenshot`, the actions,
  `wait_for` a text, `expect`, `detect` on demand (all detectors or the kinds named), `findings` so
  far, `report_bug`, `replay` a recorded flow, `finish`.
- Your own testers beside the presets: `--persona-file` (a brief, a title, a viewport) or
  `--brief`. The detectors and their thresholds are choices: `--detectors a,b|none`, `--stuck-ms`;
  how alike two reports must be to merge: `--merge-words`, `--merge-same-page`.
