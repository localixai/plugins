# Changelog

What changes in test-anything, newest first, in the words of the person who uses it. A change adds
its line under "Unreleased" in the same commit; `scripts/release.mjs` at the hub's root turns that
section into the version it releases.

## Unreleased

- An Android phone to test on needs no Android Studio and no Java: the agent asks you about Google's
  terms once and brings the rest with `twin setup android`. The same command readies Linux and an iPhone,
  and `twin doctor` mends a twin that will not start. This needs twin 0.4.0.
- The plugin has a mark of its own.

## 0.2.1

- **Docs of its own,** in the plugin's `docs/` folder and on localix.ai/plugins/docs: a first test, every system, the device matrix.
  The README is a page again. The address in `/plugin` leads to the plugin's folder on GitHub.

## 0.2.0

- Your agent is the tester: the plugin gives it MCP tools to drive a web app in Chromium or a
  native app in a twin, in any order. On macOS, Linux and Android it reads the app as an
  accessibility tree; on an iPhone, and on Windows attached to twin by its screen, it looks at the
  screen and taps, swipes and types there. `run` runs a command on the machine on every system. `open` takes the app, who the
  agent plays (`as`), the viewport, the colour scheme, which detectors look and how long loading
  may last, and where the run goes.
- A native app that crashes is found with no model: from the crash log on Android, the crash
  reports on macOS and the iPhone Simulator, the process gone on Linux. The step that crashed it
  is recorded, so its replay stops there too.
- When twin, a twin or a tool inside one is missing, the `test` skill sets it up and goes on.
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
- `matrix` pictures every screen of a web app on many devices into one labelled contact sheet
  (screen · device · size · scheme · lane) and finds what breaks by screen size. Devices are
  presets from 320 px phones through a foldable and tablets to 1920 px laptops, each with its pixel
  density, touch and safe areas; Chromium, real Safari in an iOS Simulator and Edge on Windows are
  its lanes, and a lane that cannot run is named with its reason. `devices` lists the presets and
  the lanes ready here; `test-anything matrix <url>` runs it from a terminal.
- A matrix picture waits until the page has really painted (fonts, animations, a frame with content
  that holds still, on a page 3 s old), and a screen that stays blank is a `blank-screen` finding.
  A screen may click controls by name to reach a state, and `--spec` runs a saved matrix from the
  terminal.
- The `android` lane runs the matrix on Chrome on an Android device of the lab's twin: the real
  viewport, density and touch, every detector, over Chrome's DevTools socket; a foldable or a
  tablet is the same device set to that size, put back after, the twin stopped again if it was
  stopped. `--twin NAME` picks the twin.
- `small-target` judges the area a finger hits, not the box: a control grown to 44 px by an
  invisible layer is not reported; controls under another layer or invisible, and words inside
  running text, are not targets, and an edge-swipe strip is let through when hit-testing.
- Four geometry detectors, off in ordinary sessions and on in the matrix: text cut off, touch
  targets under 44 px, content hidden under a fixed bar, and a bar's controls in the notch or home
  indicator area. `open` takes a `device`, and the report shows the contact sheet.
- The `test` skill says what the tools can do and what good testing looks like; six personas to
  start from are in its references, and the agent may write its own.
- An Agent Plugins 1.1 plugin (`plugin.json`, `mcp.json`, `skills/`) and a Claude Code plugin in
  the `localix-lab` marketplace. The first start fetches Playwright once into the plugin's data
  folder, checked against pinned sums; the first page opened, Chromium.
