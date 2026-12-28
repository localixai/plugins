---
name: test
description: Test an app the way people use it, on any system - a web app in Chromium, or a native app on a twin (macOS, Linux, Android, iPhone; Windows attached by its screen) - through test-anything's MCP tools; read the app as an accessibility tree where the system gives one, work by the screen where it does not, run commands on the machine; detectors catch console errors, failed requests, broken links, overflow, unnamed controls, missing alt text, stuck loading and crashes with no model; every session leaves a flow that replays with no model; the device matrix pictures every screen of a web app on phones, a foldable, tablets and laptops (Chromium, Safari in an iOS Simulator, Chrome on Android, Edge on Windows) into one contact sheet. Use when asked to test, QA or explore an app, find bugs before a release, check a page at a phone width or for accessibility, check an app on many devices, OSes or browsers, or check that a change did not break a flow that worked.
---

# Testing an app with test-anything

test-anything gives you a tester's hands and memory: an app you can read and act on, detectors
that see what needs no judgment, a recorder that turns what you did into a test, and a report.
These are building blocks. How you test, in what order, as whom, and when you are done is yours:
everything with a default (personas, viewport, detectors, thresholds) is a default you can replace.

## The tools

| Tool                                                | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `open`                                              | Starts a session: a URL, or `twin:NAME:APP` for an app on a twin (see "Apps on other systems"). Options: `as` (who you play, names the session), `viewport` and `device` (the web), `color_scheme`, `detectors`, `stuck_ms`, `prepare` (a command run once the app is up), `fresh` (a fresh clone of the twin), `os` and `shell` (a machine attached by its screen), `out` (the run's folder, first open only). With a session open, goes to another address, or starts the app again. |
| `snapshot`, `screenshot`                            | The app as an accessibility tree with refs; a picture of the screen.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `click`, `fill`, `select`, `check`, `press`, `back` | Act on an element by its ref. Recorded by role and name, never by coordinates.                                                                                                                                                                                                                                                                                                                                                                                                         |
| `tap`, `swipe`, `type`                              | Act on the screen itself, at points of the last screenshot: for what the tree does not show (a canvas, a game, a map) and for a system with no tree.                                                                                                                                                                                                                                                                                                                                   |
| `run`                                               | A command on the twin's machine, its output: install or reset the app, read its log, change a setting, put a file in place. Recorded, so a replay does it too.                                                                                                                                                                                                                                                                                                                         |
| `wait_for`                                          | Waits until a text shows; use it before judging a slow screen.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `expect`                                            | Records what the screen must show, so a replay checks it.                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `detect`                                            | Runs the detectors now (all, or the kinds you name). They also look after every step.                                                                                                                                                                                                                                                                                                                                                                                                  |
| `findings`                                          | Everything found in this session: your reports and the detected.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `report_bug`                                        | One defect, while the screen still shows it: expected, actual, steps, severity. The screenshot and a clip are attached.                                                                                                                                                                                                                                                                                                                                                                |
| `finish`                                            | Ends the session: its flow goes to the run's `tests/`, the report is written again and its path returned.                                                                                                                                                                                                                                                                                                                                                                              |
| `phone_pass`                                        | Walks every flow of the run again at a phone's width with no model while the detectors look. Web only.                                                                                                                                                                                                                                                                                                                                                                                 |
| `matrix`                                            | Pictures every screen of a web app on many devices into one labelled contact sheet; see "The device matrix".                                                                                                                                                                                                                                                                                                                                                                           |
| `devices`                                           | The device presets, and which matrix lanes can run on this machine now.                                                                                                                                                                                                                                                                                                                                                                                                                |
| `replay`                                            | Walks a `.flow.json`, or a folder of them, with no model and says where each first differs; `base` for another address, `update` to record the checkpoints again after an intended change.                                                                                                                                                                                                                                                                                             |

A run is one folder: a subfolder per session, the flows in `tests/`, `report.html` and
`report.json`. It lives in the plugin's data folder unless the first `open` names `out`; to keep
the flows with the project, name a folder in it. The first web session downloads Chromium once
(about 300 MB).

## Apps on other systems

A web app needs nothing more: it runs in Chromium here. A native app runs on a twin, a virtual
machine of [localix-twin](https://github.com/localixai/localix-twin) on this Mac (Apple silicon).
`twin:NAME:APP` names the twin and the app; test-anything asks twin which system it runs.

| System               | You get                                                                         | The app is                                                          | Before the first session                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS                | the tree (agent-desktop in the guest)                                           | its name: `twin:mac:Calculator`                                     | `agent-desktop` installed in the twin, once (below); an app you copied in opened once by its path (`run` `open /Applications/App.app`) so macOS knows its name |
| Linux (Ubuntu, Xfce) | the tree (AT-SPI) for GTK apps, and Qt ones (started with `QT_ACCESSIBILITY=1`) | the command that starts it: `twin:box:gnome-calculator`             | `run` `sudo apt-get install -y gir1.2-atspi-2.0` once; without it you work by the screen                                                                       |
| Android              | the tree (`uiautomator`)                                                        | its package: `twin:pixel:com.example.app`                           | the APK installed: `twin put` it in, then `run` `pm install -r /data/local/tmp/app.apk`                                                                        |
| iPhone               | the screen only: the Simulator gives no tree                                    | its bundle id: `twin:iphone:com.example.app`                        | `run` `install /path/to/App.app` (a Simulator build)                                                                                                           |
| Windows              | the screen; `run` is PowerShell over `shell` (no windows, no tree there)        | its program: `twin:win:notepad.exe`, with `os: windows` and `shell` | attached by its screen, below                                                                                                                                  |

Where there is a tree, act by refs: the test records role and name and survives a moved button.
Where there is only the screen, `screenshot`, then `tap`/`swipe`/`type`/`press` at what you see,
and `expect` nothing you cannot read: write down what you checked by eye in the report. `run`
works everywhere and is often the shortest way to a state (seed data, clear storage, read a log).
Crashes are caught on macOS and iPhone (the crash reports), Android (the crash log) and Linux (the
app's process gone) without you asking; on macOS the twin is told to show no "quit unexpectedly"
dialog, so one crash does not cover the next session's app.

**When something is missing, set it up yourself, then go on.** Ask the person only for what needs
them: a download they must accept, a password, a licence.

- **twin.** `twin version` answers when it is there. To install it:
  `mkdir -p ~/.local/bin && curl -fsSL https://github.com/localixai/localix-twin/releases/latest/download/twin-macos-arm64.tar.gz | tar -xz -C ~/.local/bin`.
- **A twin of each system.** `twin list` shows the twins. What a system needs comes by `twin setup`
  (twin 0.4.0 or later: install it again when `twin version` says an older one); it says how far it is
  and, run again, brings only what is missing. `twin setup linux`. `twin setup android` alone names
  Google's terms and what will come, about 2.4 GB: ask the person, then `--accept-licenses`; no
  Android Studio and no Java. `twin setup ios` waits while the person gets Xcode from the App Store.
  Then `twin create box --os linux`, `twin create pixel --os android`, `twin create iphone --os ios`,
  and `twin up NAME --wait`. macOS needs its image once: `twin image install` (about 30 minutes, most
  of it Apple's download), then `twin create mac --from tahoe`. A twin that will not start:
  `twin doctor` says why, `twin doctor --fix` mends it.
- **agent-desktop for macOS**, once per base twin, then `fresh` clones it per session:
  `twin put mac "$(readlink -f "$(command -v agent-desktop)")" /tmp/agent-desktop` and
  `twin sh mac --sudo -- 'install -m 755 /tmp/agent-desktop /usr/local/bin/agent-desktop'`
  (`npm i -g agent-desktop` on this Mac first when it is not here).
- **Windows.** twin has no Windows guest and does not install Windows. It drives one by its screen:
  Windows 11 on Arm under QEMU with VNC on this Mac, set up once by the steps in twin's docs
  (`docs/windows` on its site: QEMU, the ISO, the virtio drivers, OpenSSH), then
  `twin attach win --screen 'vnc://:PASSWORD@127.0.0.1:5905'`. Open with `os: windows` and
  `shell: ssh -p 2222 USER@127.0.0.1`: test-anything starts the app on the signed-in desktop
  through a scheduled task. Windows gives that window no keyboard focus: `tap` it before you
  `type`. `run` is PowerShell in SSH's own session, which has no desktop: it reads files, logs,
  processes and the registry, never a window or its controls, so check what is on screen by
  `screenshot`. Keep Windows' layout English (US); only ASCII types through the screen.
- **One machine at a time.** A twin takes memory; `twin down` the ones you are done with.

## Ways to work

Pick what the question needs; these are starting points, not steps.

- **One careful pass.** Drive the app yourself through the paths that matter, `expect` what must
  hold, `report_bug` what you reproduced, `finish`.
- **Several testers.** Different people break different things. Run sessions one after another
  with a different `as` and way of using the app each time, or, when your host has subagents, give
  each one a persona and its own session (`references/personas.md` has six to start from; write
  your own for the app at hand).
- **The same app on several systems.** One session per twin; the same flow on each tells you
  where they differ.
- **A regression check.** `replay` the run's `tests/` (or the project's) against the new build;
  a difference is either a bug or an intended change you confirm with `update`.
- **Many screens at once.** `matrix` over a web app's screens and a spread of devices, then look
  at the sheet: outlined cells have findings.
- **A phone and accessibility look.** `open` with a phone `viewport`, or `phone_pass` over what
  you recorded; the detectors name unnamed controls, missing alt text and overflow.

## The device matrix

`matrix` answers "where does the layout break?" in one call: the screens of a web app (paths, or
seed addresses that set state and redirect) on every device asked for, each picture labelled
`screen · device · size · scheme · lane` in one PNG (`contact-sheet.png` in the run folder; open it
with your image viewer) and the geometry findings in the report. Defaults: the start page, the
`core` devices (a small phone, a current phone, a foldable closed, a tablet, a laptop), the
app's own colour scheme, Chromium.

- **Devices.** Presets from 320 px phones to 1920 px laptops, `phones`, `foldables`, `tablets`,
  `laptops`, `core`, `all`, or a bare `390x844`. `devices` lists them. Each emulates the screen,
  pixel density, touch and safe-area insets (notch, home indicator).
- **Geometry detectors**, on in the matrix and in `open`/`detect` by name: `clipped-text`,
  `small-target` (the area a finger hits is under 44 px, touch screens only: an invisible hit layer such as `::after` counts, so a 36 px pill grown to 44 px is fine; controls a finger cannot reach, under another layer or invisible or inert, are counted as hidden, not reported; words inside running text and an edge-swipe strip (full height, 24 px or narrower, `touch-action` none or pan, found by computed style; a point off the screen is no miss) are let through), `under-fixed-bar` (content hidden by a fixed
  bar at the start or end of the page), `safe-area` (a fixed bar's controls in the notch or home
  indicator area, when the page asks to cover the screen). They measure the page and scroll it
  once, so they are off in an ordinary session.
- **Lanes.** `chrome` (default), `safari-ios` (real Safari in an iOS Simulator that is already
  booted: pictures only, no DOM, so run `chrome` beside it for findings; the lane never boots,
  stops or re-themes a simulator), `android` (Chrome on an Android device of the lab's `localix-twin`: the lane starts the twin with `twin up`, forwards Chrome's DevTools socket with `adb forward`, sets a foldable or a tablet with `wm size` and `wm density` and puts everything back, the twin stopped again if it was stopped; all detectors run on the real viewport; `twin` names the twin), `edge-windows` (Edge on a Windows machine through its
  DevTools `endpoint`; desktop devices only). A lane that cannot run is named with its reason.
- **Painted before pictured.** Each picture waits for fonts, running animations and a frame that is
  not flat and has held still, on a page at least `settle_ms` (3000) old; a screen that never paints
  is a `blank-screen` finding, not an empty tile. Safari in a simulator cannot be told this: the
  lane waits for a picture that differs from the page before and holds still.
- **Screens that need state.** A screen's `path` may be a seed address that writes storage and
  redirects (`/__seed?go=/home`), and its `click` lists controls (by name, role `button` unless
  given) to press once it is ready. `flows` walks recorded flows on each device, a picture per step
  that changes the screen.
- **No model after the first call.** The spec is kept in the run's `tests/` as `*.matrix.json`;
  pass it as `spec` to run the same matrix again. Each device and scheme leaves a flow (from two
  screens on) that `replay` walks on that device.
- Servers on ports WebKit blocks (4190, 6000, 6667…) show "Safari can't open the page"; pick
  another port. `simctl` cannot close a Safari tab: the same address reuses its tab, other addresses
  pile up, and the lane never closes any; tabs from earlier runs show in an iPad's tab strip.

## What good testing looks like

- **A bug is something you reproduced.** Expected and actual in the app's own words, the shortest
  steps that show it, the screen in the wrong state. A detected finding is a fact about the page;
  still look at its context before calling it a bug.
- **Risk first.** The paths people take most and the ones that lose data or money: forms with
  wrong, empty and huge input, zero and duplicates, cancel, double submit, reload, back, a phone's
  width, the keyboard alone.
- **Leave a test behind.** Every finished session is a flow; the ones that matter belong in the
  project so `replay` guards them.
- **Doubt the tool before the app.** When input seems not to arrive or a tap misses, check another
  way (a `screenshot`, `run` to read the state) before you call it a bug; say which you did.
- **Say what you did not cover.** The screens and states you never reached are part of the result.

## Safety

On an app you do not own or that serves real people, only look: no purchases, no messages sent,
no accounts created or changed, no real personal data typed, unless the person asked for exactly
that. Prefer a local or staging address.
