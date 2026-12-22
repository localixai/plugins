<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="test-anything">
  </picture>
</p>

<h1 align="center">test-anything</h1>

<p align="center">
  <strong>Your agent tests the app, and its path becomes a test</strong>
</p>

<p align="center">
  A web app in Chromium, or a native app on macOS, Linux, Android or an iPhone in a twin, and
  Windows by its screen. It reports bugs with a clip and a screenshot, detectors catch what needs
  no judgment, and every path it walks replays later with no model.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/web%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20Android%20%C2%B7%20iPhone-black" alt="Web, macOS, Linux, Android and iPhone apps">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#every-system">Every system</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#measured">Measured</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://localix.ai/plugins/test-anything">localix.ai/plugins/test-anything</a>
</p>

<p align="center">
  <img src="assets/systems.jpg" width="860" alt="One small shop app tested on five systems: in a browser, in a Linux window, in a macOS window, on an Android phone and on an iPhone, each a real screenshot">
</p>

> [!NOTE]
> It runs inside your agent: Claude Code, or any client of Agent Plugins 1.1. The
> plugin's MCP server needs Node 20 or later. A web app needs nothing else; a native app runs in a
> twin of [localix-twin](https://github.com/localixai/localix-twin) on a Mac with Apple silicon,
> and the agent sets that up itself the first time.

## Quick start

1. Add the plugin to Claude Code:

   ```sh
   claude plugin install test-anything --marketplace localixai/plugins
   ```

   Another Agent Plugins client installs this folder as it installs any plugin: it reads
   `plugin.json`, `mcp.json` and `skills/`.

2. Ask your agent to test the running app:

   > Test http://localhost:4173/ like a first-time user and like someone on a phone.

   or a native one:

   > Test the Android build in app/build/outputs/apk/debug on a phone.

   It drives the app through the plugin's tools and gives you the report's path. The first start
   fetches Playwright once (about 10 MB) into the plugin's data folder, and the first page opened
   downloads Chromium once (about 300 MB) into the same folder.

3. After a change, ask it to replay what it recorded:

   > Replay the flows from the last run against the new build.

   The replay runs with no model and stops at the first step whose screen differs.

## What it does

<p align="center">
  <img src="assets/demo.gif" width="860" alt="A tour of one report: three testers on a shop, the counts by severity, a bug with expected, actual, steps and the screen, the detectors' findings, and the sessions whose paths replay as tests">
</p>

| Feature            | What you get                                                                                                                                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Personas**       | Six ways of looking at an app to start from (first-time, power-user, careless, edge-states, phone, keyboard); your agent plays them or writes its own, one session each.                                                                                                                             |
| **Bug reports**    | Expected and actual, the steps, a full-size screenshot and a clip of the seconds before.                                                                                                                                                                                                             |
| **Detectors**      | Console errors, failed requests, links to missing pages, sideways overflow, unnamed controls, images with no alt, loading that never ends, and a native app that crashes: found with no model after every step, in every replay, and at a phone's width on request.                                  |
| **Device matrix**  | Every screen on phones, a foldable, tablets and laptops (Chromium, real Safari in an iOS Simulator, Edge on Windows) in one labelled contact sheet, with the layout faults that only show on some screens: cut-off text, small touch targets, content under a fixed bar, controls in the notch area. |
| **Flows**          | Every session is saved as steps found by role and accessible name where the system gives a tree, and by the screen where it does not (an iPhone, Windows).                                                                                                                                           |
| **Replay**         | The flows run again with no model and stop at the first step whose screen differs, with the line and a screenshot. `update` records the checkpoints again after an intended change.                                                                                                                  |
| **Same each time** | The clock and every random source are fixed alike in recording and replay.                                                                                                                                                                                                                           |
| **One report**     | A single offline HTML file: counts by severity and source, every finding with its evidence, the sessions and their flows.                                                                                                                                                                            |
| **Native apps**    | macOS, Linux, Android and iPhone apps in a twin, each session in a fresh clone with `fresh`; Windows by its screen. [Every system](#every-system) has the details.                                                                                                                                   |

## Every system

A web app runs in Chromium on your machine. A native app runs in a twin, a virtual machine of
[localix-twin](https://github.com/localixai/localix-twin), and you name it as `twin:NAME:APP`. The
agent reads the app as an accessibility tree where the system gives one, and works by the screen
where it does not. On every system it can also run a command on the machine, which is often the
shortest way to a state: seed data, clear storage, read a log.

| System  | The agent sees               | The app is named by        | Crashes found from     |
| ------- | ---------------------------- | -------------------------- | ---------------------- |
| Web     | the tree, in Chromium        | its address                | the console            |
| macOS   | the tree (agent-desktop)     | its name                   | the crash report       |
| Linux   | the tree (AT-SPI), GTK or Qt | the command that starts it | the process gone       |
| Android | the tree (`uiautomator`)     | its package                | the crash log          |
| iPhone  | the screen                   | its bundle id              | the Simulator's report |
| Windows | the screen                   | its program                | none yet               |

When twin, a twin or a tool inside one is missing, the agent installs it by the
[skill](skills/test/SKILL.md)'s steps and asks you only for what needs you. twin has no Windows
guest: you run Windows 11 under QEMU by twin's guide and attach it by its screen; the skill says
how.

## Device matrix

One call pictures every screen of a web app on many devices and says where the layout breaks:

```
test-anything matrix https://example.com/ --screens /,/pricing --devices core,fold-open \
  --schemes dark,light --lanes chrome,safari-ios
```

Your agent calls the same thing as the `matrix` tool (`devices` lists the presets and the lanes
ready on your machine). The result is `contact-sheet.png`: one cell per screen and device, labelled
`screen · device · size · scheme · lane`, outlined when a detector found something, with the
findings in `report.html`.

| Lane           | What it is                                                                                                                                             | Needs                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `chrome`       | Chromium with the device's screen, density, touch and safe areas emulated; all detectors; each device leaves a flow                                    | nothing more                                                                                                                     |
| `safari-ios`   | Real Safari in an iOS Simulator that is already booted; pictures only                                                                                  | Xcode (`xcrun simctl`), a booted simulator                                                                                       |
| `edge-windows` | Edge or Chrome on a Windows machine, driven through its DevTools port; desktop devices only                                                            | `--endpoint http://127.0.0.1:PORT`, a tunnel to a browser started with `--remote-debugging-port=PORT`                            |
| `android`      | Chrome on an Android device of the lab's `localix-twin`, driven over its DevTools socket: the device's real viewport, density and touch; all detectors | `twin` and the Android SDK's `adb`; an Android twin (`twin create phone --os android`), `--twin NAME` for another than the first |

A picture is taken once the page has painted: fonts ready, no visible animation running, a frame
with content that has held still, on a page at least 3 s old (`settle_ms`). A screen that stays one
flat colour is reported as `blank-screen`, never kept as an empty tile.
A screen that needs state is a seed address that writes storage and redirects, and may click
controls by name to reach a state (a session's first card).
Safari: `simctl` can open an address but cannot close a tab. The same address reuses its tab, every
other address is a new one, and the lane never closes tabs (its own or anyone's), so tabs from
earlier runs show in an iPad's tab strip; close them in the simulator by hand. The matrix is kept
as `*.matrix.json` in the run's `tests/` and runs again with no model. Android runs through `twin`:
the lane starts a stopped twin with `twin up`, opens Chrome on it, forwards its DevTools socket with
`adb forward`, makes the app's `localhost` reachable with `adb reverse`, and sets a foldable or a
tablet as the same device with `wm size` and `wm density`. Afterwards it puts the screen back,
removes the forwards and stops the twin if it started it. Phones, foldables and tablets run there,
laptops do not. A tab opened by the matrix is closed; others are left. Without `twin` or the SDK
the lane says so and is skipped.

A control is small when the area a finger hits is under 44 px, not when its box is: points around
the control's centre (a 42×42 square: corners and edges) are hit-tested, so a pill grown to 44 px
by an invisible `::after` layer is not reported, and a plain 36 px one is. Only a control a finger
can reach is judged: one under another layer (the screen beneath a stacked page, a closed panel),
under an `aria-hidden` or `inert` ancestor, or invisible (`opacity: 0`) is counted as hidden and is
no finding, and so is a word inside running text (WCAG 2.5.8's inline exception). A full-height
strip at a screen edge, 24 px wide or less with `touch-action` none or a pan axis (an edge-swipe
zone, even transparent or draggable with an inline transform: found by computed style), is let
through while hit-testing, since it takes gestures and passes a tap. A probe point off the screen is
no miss.

## How it works

```mermaid
flowchart LR
  agent["your agent"] --> mcp["test-anything MCP server"]
  mcp --> web["Chromium"]
  mcp --> twins["twins: macOS, Linux, Android, iPhone"]
  mcp --> win["Windows, by its screen"]
  mcp --> lanes["device matrix: Safari, Chrome on Android, Edge"]
  mcp --> run["run folder: flows, findings, clips"]
  run --> replay["replay (no model)"]
  run --> report["report.html"]
```

Your agent reads the app as an accessibility tree and acts by ref, or looks at the screen and taps
where the system gives no tree. The server records each action
as a locator and a checkpoint (the tree, the address and console errors once the screen stops
changing), and looks at the page after every step for what the detectors know. `replay` does the
steps by those locators and waits for each checkpoint. Which sessions to run, who to play in each
and when to stop is the agent's call.

## Measured

One small shop with six seeded bugs, built natively for four systems, each tested by one headless
Claude Code session with these tools alone (2026-12-11):

| System  | Seeded bugs found of 6 | Other real faults | False reports |  Time |  Cost | Its flows, replayed with no model |
| ------- | ---------------------: | ----------------: | ------------: | ----: | ----: | --------------------------------- |
| Linux   |                      6 |                 1 |             0 |  3:53 | $1.33 | green twice                       |
| Android |                      6 |                 5 |             0 | 11:06 | $1.66 | green twice                       |
| iPhone  |                      5 |                 3 |             0 |  3:39 | $1.26 | green twice                       |
| macOS   |                      6 |                 3 |             0 |  4:12 | $1.33 | green twice                       |

On the iPhone the sixth, a button with no accessible name, cannot be seen without a tree.

The web app, from the earlier passes:

Measured in 0.1 with headless Claude Code sessions driving these tools. Seeded bugs found of 8, two runs each (the task tracker once in the fourth row, the last row one run), with the detectors;
the last two rows end with the phone pass. The rows above gave each persona its own session; the last is the plugin as it ships, one agent session playing the three testers one after another (2 min 2 s; it missed the wrong cart total, an email without "@" at checkout and the reviews that never load). The task tracker was written after the prompts and
detectors were frozen and never used to tune them.

| Personas                            | Model  | Shop | Task tracker | False positives |   Cost a run |
| ----------------------------------- | ------ | ---: | -----------: | --------------: | -----------: |
| first-time                          | Sonnet | 5, 6 |         5, 6 |               0 |   $0.11-0.17 |
| first-time, careless, keyboard      | Sonnet | 5, 5 |         6, 6 |               0 |   $0.33-0.38 |
| first-time                          | Haiku  | 4, 3 |         5, 6 |               1 | $0.008-0.014 |
| first-time, careless, edge-states   | Sonnet | 7, 8 |            7 |               1 |   $0.38-0.50 |
| the same three, one session in turn | Sonnet |    5 |              |               0 |        $0.31 |

| Replay, no model                                | Result                                               |
| ----------------------------------------------- | ---------------------------------------------------- |
| localix-flashcards, 37 recorded steps           | green twice, 16 s; a renamed button fails at step 15 |
| Shop, 4 flows (70 steps) on two regressions     | 8 of 8 fail at the first step that shows the change  |
| Calculator in a fresh macOS twin, 16 steps      | green twice; a regression fails at step 1            |
| Installed from the package on Node 20, 20 steps | green, 13 s, with three seeded bugs detected         |

<sub>Source: [`results/2026-12-11-every-system.md`](results/2026-12-11-every-system.md), [`results/2026-12-10-edge-states-and-phone-pass.md`](results/2026-12-10-edge-states-and-phone-pass.md), [`results/2026-12-10-detectors-and-package.md`](results/2026-12-10-detectors-and-package.md)
and [`results/2026-12-10.md`](results/2026-12-10.md), with every run and how to run it again.</sub>

## Documentation

| Page                                     | What it covers                                            |
| ---------------------------------------- | --------------------------------------------------------- |
| [The `test` skill](skills/test/SKILL.md) | The tools and how an agent tests with them                |
| [Device matrix](#device-matrix)          | The devices, the lanes and the contact sheet              |
| [Results](results/)                      | Every measured run and how to repeat it                   |
| [AGENTS.md](AGENTS.md)                   | The layers, the rules and the checks                      |
| [SECURITY.md](SECURITY.md)               | What it can reach: the app, the model, the network, files |

## Support

test-anything is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix). Questions and bugs: [SUPPORT.md](SUPPORT.md).

## Contributing

Start with [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md). `scripts/check` runs
every gate, the bundle check and the unit tests; `scripts/check --all` adds the browser tests.

## License

[MIT](LICENSE).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
