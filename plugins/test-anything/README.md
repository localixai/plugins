<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="test-anything">
  </picture>
</p>

<h1 align="center">test-anything</h1>

<p align="center">
  <strong>Your agent tests the app, and its path becomes a test</strong>
  <br>
  A web app in Chromium, or a native app on macOS, Linux, Android or an iPhone in a twin, and Windows by
  its screen. It reports bugs with a clip and a screenshot, detectors catch what needs no judgment, and
  every path it walks replays later with no model.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/tag/localixai/plugins?filter=test-anything-v*&label=version&color=black" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/web%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20Android%20%C2%B7%20iPhone-black" alt="Web, macOS, Linux, Android and iPhone apps">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#measured">Measured</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="assets/systems.jpg" width="860" alt="One small shop app tested on five systems: in a browser, in a Linux window, in a macOS window, on an Android phone and on an iPhone, each a real screenshot">
</p>

## Install

```sh
claude plugin install test-anything --marketplace localixai/plugins
```

Restart Claude Code, start your app and ask your agent:

> Test http://localhost:4173/ like a first-time user and like someone on a phone.

or, for a native one:

> Test the Android build in app/build/outputs/apk/debug on a phone.

It drives the app through the plugin's tools and gives you the report's path. After a change, ask it to
replay what it recorded:

> Replay the flows from the last run against the new build.

It needs Node 20 or later, and fetches Playwright and Chromium once (about 310 MB). A web app needs nothing
else. A native app runs in a twin of [localix-twin](https://github.com/localixai/localix-twin) on a Mac with
Apple silicon, and the agent sets that up itself the first time. The folder is also an Agent Plugins 1.1
package, for any other client.

## What it does

<p align="center">
  <img src="assets/demo.gif" width="860" alt="A tour of one report: three testers on a shop, the counts by severity, a bug with expected, actual, steps and the screen, the detectors' findings, and the sessions whose paths replay as tests">
</p>

| Feature | What you get |
| --- | --- |
| **Testers** | Six ways of looking at an app to start from (first-time, power user, careless, edge states, phone, keyboard). Your agent plays them or writes its own, one session each. |
| **Bug reports** | Expected and actual, the steps, a full-size screenshot and a clip of the seconds before. |
| **Detectors** | Console errors, failed requests, dead links, sideways overflow, unnamed controls, images with no alt, endless loading and crashes, found with no model after every step. |
| **Replay** | Every session is a flow that runs again with no model and stops at the first step whose screen differs. The clock and every random source are fixed alike both times. |
| **[Device matrix](docs/device-matrix.md)** | Every screen on phones, a foldable, tablets and laptops in one labelled picture, with the layout faults only some screens show. |
| **[Native apps](docs/systems.md)** | macOS, Linux, Android and iPhone apps in a twin, each session in a fresh clone if you like; Windows by its screen. |
| **One report** | A single offline HTML file: the counts, every finding with its evidence, the sessions and their flows. |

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
where the system gives no tree. The server records each action as a locator and a checkpoint (the tree,
the address and console errors once the screen stops changing), and looks at the page after every step
for what the detectors know. Which sessions to run, who to play in each and when to stop is the agent's
call.

## Measured

One small shop with six seeded bugs, built natively for four systems, each tested by one headless
Claude Code session with these tools alone (2026-12-11):

| System | Seeded bugs found of 6 | Other real faults | False reports | Time | Cost | Its flows, replayed with no model |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Linux | 6 | 1 | 0 | 3:53 | $1.33 | green twice |
| Android | 6 | 5 | 0 | 11:06 | $1.66 | green twice |
| iPhone | 5 | 3 | 0 | 3:39 | $1.26 | green twice |
| macOS | 6 | 3 | 0 | 4:12 | $1.33 | green twice |

On the iPhone the sixth, a button with no accessible name, cannot be seen without a tree.

Two web apps with eight seeded bugs each, in version 0.1: a run found 3 to 8 of them for $0.01 to $0.50,
depending on the model and on how many testers it played.

| Replay, no model | Result |
| --- | --- |
| A flashcards app, 37 recorded steps | green twice, 16 s; a renamed button fails at step 15 |
| The shop, 4 flows (70 steps) on two regressions | 8 of 8 fail at the first step that shows the change |
| Calculator in a fresh macOS twin, 16 steps | green twice; a regression fails at step 1 |
| Installed from the package on Node 20, 20 steps | green, 13 s, with three seeded bugs detected |

<sub>Source: [`results/`](results/), every run and how to run it again.</sub>

## Documentation

| Page | What it covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | The first test, the report, and a replay after a change |
| [Every system](docs/systems.md) | What the agent sees on each, how an app is named, how a crash is found |
| [Device matrix](docs/device-matrix.md) | The devices, the lanes and the contact sheet |
| [The `test` skill](skills/test/SKILL.md) | The tools, and how an agent tests with them |

The same pages, with a search: [localix.ai/plugins/docs](https://localix.ai/plugins/docs/test-anything).

## Support

test-anything is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

Questions and bugs: [open an issue](https://github.com/localixai/plugins/issues/new/choose).
A security problem: privately, as [SECURITY.md](SECURITY.md) says.

## Contributing

[AGENTS.md](AGENTS.md) has the layers, the rules and the checks. The repository's
[CONTRIBUTING.md](https://github.com/localixai/plugins/blob/main/CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
