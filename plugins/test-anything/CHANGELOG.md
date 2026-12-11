# Changelog

What changes in test-anything, newest first, in the words of the person who uses it. A change adds
its line under "Unreleased" in the same commit; `scripts/release.mjs` at the hub's root turns that
section into the version it releases.

## Unreleased

- Your agent is the tester: the plugin gives it MCP tools to drive a web app in Chromium or a
  macOS app in a twin, by the accessibility tree, in any order. `open` takes the app, who the
  agent plays (`as`), the viewport, the colour scheme, which detectors look and how long loading
  may last, and where the run goes.
- Seven detectors need no model and look after every step and in every replay: console errors,
  failed requests, links to missing pages, sideways overflow, controls with no name, images with
  no alt text, and loading that never ends. `detect` runs them on demand.
- Bugs come with the steps, expected and actual, a screenshot and a short clip. A tester's report
  of something a detector found joins that finding, marked "also detected".
- Every session is recorded as a flow of steps found by role and accessible name. `replay` walks
  a flow, or a folder of them, with no model and says where each first differs; `update` records
  the checkpoints again after an intended change. Randomness and the clock are fixed alike.
- `phone_pass` walks every flow of the run again at 390×844 with no model while the detectors
  look.
- One offline HTML report per run, rewritten after each session: the findings by severity, each
  with its evidence, and the sessions with their flows.
- The `test` skill says what the tools can do and what good testing looks like; six personas to
  start from are in its references, and the agent may write its own.
- An Agent Plugins 1.1 plugin (`plugin.json`, `mcp.json`, `skills/`) and a Claude Code plugin in
  the `localix-lab` marketplace. The first start fetches Playwright once into the plugin's data
  folder, checked against pinned sums; the first page opened, Chromium.
