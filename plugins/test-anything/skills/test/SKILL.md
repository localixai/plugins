---
name: test
description: Test an app the way people use it - drive a web app in Chromium or a macOS app in a twin through test-anything's MCP tools; detectors catch console errors, failed requests, broken links, overflow, unnamed controls, missing alt text and stuck loading with no model; every session leaves a flow that replays with no model. Use when asked to test, QA or explore an app, find bugs before a release, check a page at a phone width or for accessibility, or check that a change did not break a flow that worked.
---

# Testing an app with test-anything

test-anything gives you a tester's hands and memory: an app you drive by its accessibility tree,
detectors that see what needs no judgment, a recorder that turns what you did into a test, and a
report. How you test is yours: the tools take any order, and everything below that has a default
(personas, viewport, detectors, thresholds) is a default you can replace.

## The tools

| Tool                                                | What it does                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `open`                                              | Starts a session on an app: a URL, or `twin:NAME:APP` for a macOS app in a twin. Options: `as` (who you play, names the session), `viewport` (`390x844` is a phone), `color_scheme`, `detectors`, `stuck_ms`, `out` (the run's folder, first open only). With a session open, goes to another address. |
| `snapshot`, `screenshot`                            | The screen as an accessibility tree with refs; a picture of it.                                                                                                                                                                                                                                        |
| `click`, `fill`, `select`, `check`, `press`, `back` | Act on an element by its ref. Each is recorded by role and name, never by coordinates.                                                                                                                                                                                                                 |
| `wait_for`                                          | Waits until a text shows; use it before judging a slow screen.                                                                                                                                                                                                                                         |
| `expect`                                            | Records what the screen must show, so a replay checks it.                                                                                                                                                                                                                                              |
| `detect`                                            | Runs the detectors now (all, or the kinds you name). They also look after every step.                                                                                                                                                                                                                  |
| `findings`                                          | Everything found in this session: your reports and the detected.                                                                                                                                                                                                                                       |
| `report_bug`                                        | One defect, while the screen still shows it: expected, actual, steps, severity. The screenshot and a clip are attached.                                                                                                                                                                                |
| `finish`                                            | Ends the session: its flow goes to the run's `tests/`, the report is written again and its path returned. Open another session after it if you like.                                                                                                                                                   |
| `phone_pass`                                        | Walks every flow of the run again at a phone's width with no model while the detectors look. Web only.                                                                                                                                                                                                 |
| `replay`                                            | Walks a `.flow.json`, or a folder of them, with no model and says where each first differs; `base` for another address, `update` to record the checkpoints again after an intended change.                                                                                                             |

A run is one folder: a subfolder per session, the flows in `tests/`, `report.html` and
`report.json`. It lives in the plugin's data folder unless the first `open` names `out`; to keep
the flows with the project, name a folder in it. The first web session downloads Chromium once
(about 300 MB).

## Ways to work

Pick what the question needs; these are starting points, not steps.

- **One careful pass.** Drive the app yourself through the paths that matter, `expect` what must
  hold, `report_bug` what you reproduced, `finish`.
- **Several testers.** Different people break different things. Run sessions one after another
  with a different `as` and way of using the app each time, or, when your host has subagents, give
  each one a persona and its own session (`references/personas.md` has six to start from; write
  your own for the app at hand).
- **A regression check.** `replay` the run's `tests/` (or the project's) against the new build;
  a difference is either a bug or an intended change you confirm with `update`.
- **A phone and accessibility look.** `open` with a phone `viewport`, or `phone_pass` over what
  you recorded; the detectors name unnamed controls, missing alt text and overflow.

## What good testing looks like

- **A bug is something you reproduced.** Expected and actual in the app's own words, the shortest
  steps that show it, the screen in the wrong state. A detected finding is a fact about the page;
  still look at its context before calling it a bug.
- **Risk first.** The paths people take most and the ones that lose data or money: forms with
  wrong, empty and huge input, zero and duplicates, cancel, double submit, reload, back, a phone's
  width, the keyboard alone.
- **Leave a test behind.** Every finished session is a flow; the ones that matter belong in the
  project so `replay` guards them.
- **Say what you did not cover.** The screens and states you never reached are part of the result.

## Safety

On an app you do not own or that serves real people, only look: no purchases, no messages sent,
no accounts created or changed, no real personal data typed, unless the person asked for exactly
that. Prefer a local or staging address.
