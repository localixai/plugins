---
name: test
description: Test an app the way people use it with test-anything - drive a web app in Chromium or a macOS app in a twin yourself through MCP tools, or send AI personas to explore it; detectors catch console errors, failed requests, broken links, overflow, unnamed controls, missing alt text and stuck loading with no model, and every session leaves a flow that replays with no model. Use when asked to test, QA or explore an app, find bugs before a release, check a page on a phone width or for accessibility, or check that a change did not break a flow that worked.
---

# Testing an app with test-anything

test-anything gives you a tester's hands and memory: a browser (or a macOS app in a twin) you
drive by the accessibility tree, detectors that see what needs no judgment, a recorder that turns
what you did into a test, and a report. How you test is yours to decide: the tools take any
order, and the personas and thresholds below are defaults you can replace.

## What you have

**The MCP server** (`test-anything`, in this plugin):

| Tool                                                | What it does                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `open`                                              | Opens an address or `twin:NAME:APP`; the first call names the app. The only call that must come first.        |
| `snapshot`, `screenshot`                            | The screen as an accessibility tree with refs; a picture of it.                                               |
| `click`, `fill`, `select`, `check`, `press`, `back` | Act on an element by its ref. Each step is recorded by role and name, never by coordinates.                   |
| `wait_for`                                          | Waits until a text shows, up to a timeout; use it before judging a slow screen.                               |
| `expect`                                            | Records what the screen must show, so a replay checks it.                                                     |
| `detect`                                            | Runs the detectors now, all or the kinds you name, and lists what they found. They also run after every step. |
| `findings`                                          | Everything found in this session: your reports and the detected.                                              |
| `report_bug`                                        | A bug with expected, actual, steps and severity; the screenshot and a clip are attached.                      |
| `replay`                                            | Walks a recorded `flow.json` again with no model, against another address if you like.                        |
| `finish`                                            | Ends the session; its flow is in `runs/mcp-<time>/flow.json`.                                                 |

**The command**, `test-anything` below: run it as `"${CLAUDE_SKILL_DIR}/../../scripts/test-anything"`
(the plugin's own copy; Node 20 or later):

- `run <url>` sends personas: presets by id (`test-anything personas`: first-time, power-user,
  careless, edge-states, phone, keyboard), your own with `--persona-file f.json` (`id`, `brief`,
  `title`, `viewport`) or `--brief "…"`, and `--parallel`, `--model`, `--budget`. On the web it
  ends with a phone-width pass of every recorded flow (`--no-phone-pass`).
- `replay [flows | --tests dir]` walks flows with no model and exits 1 on the first difference;
  `--update` records the checkpoints again after an intended change.
- `report <run>` draws the report page again.
- The detectors and the thresholds are parameters everywhere: `--detectors a,b|none`,
  `--stuck-ms` (how long a loading screen may last, 10 s by default); on `run` and `report`,
  `--merge-words` and `--merge-same-page` (how alike two reports must be to count as one).
- `--color-scheme dark|light` asks the app for a theme.

Personas run as `claude -p`, so Claude Code must be signed in. The first page opened downloads
Chromium once (about 300 MB) and says so.

## What good testing looks like

- **A bug is something you reproduced.** Expected and actual in the app's own words, the shortest
  steps that show it, a screenshot of the wrong state. A persona's report is a lead until you
  redo its steps; a detected finding is a fact about the page, still worth a look at its context.
- **Risk first.** The paths people take most and the ones that lose data or money: forms with
  wrong, empty and huge input, zero and duplicates, cancel, double submit, reload, back, a phone's
  width, the keyboard alone.
- **Leave a test behind.** Every session is a flow; name the ones that matter and keep them in
  `tests/` so `replay` holds them in CI.
- **Say what you did not cover.** Which screens and states you never reached is part of the result.

## Safety

On an app you do not own or that serves real people, only look: no purchases, no messages sent,
no accounts created or changed, no real personal data typed, unless the person asked for exactly
that. Prefer a local or staging address.

## Example

Asked "does checkout still work after my change?" on a running shop:

1. `open` `http://localhost:4173/`, `snapshot`, add two items, open the cart, change a quantity,
   `wait_for` the total, `expect` it.
2. Try what a hurried person does: empty cart checkout, an email without "@", reload mid-way.
3. `detect` once at the end, `findings` to see the whole list, `report_bug` for what you
   reproduced, `finish`.
4. Copy the flow to `tests/checkout.flow.json`; `test-anything replay --tests tests` now guards it.
