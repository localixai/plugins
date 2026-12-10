<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="test-anything">
  </picture>
</p>

<h1 align="center">test-anything</h1>

<p align="center">
  <strong>Exploring what's next, and making it.</strong>
</p>

<p align="center">
  Your agent tests any app. It drives a web app in Chromium or a macOS app in a twin through MCP
  tools, reports bugs with a clip and a screenshot, detectors catch what needs no judgment, and
  every path it walks becomes a test that replays with no model. An Agent Plugins plugin.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/web%20%C2%B7%20macOS%20apps-black" alt="Web and macOS apps">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#measured">Measured</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="assets/demo.gif" width="860" alt="A tour of one report: three testers on a shop, the counts by severity, a bug with expected, actual, steps and the screen, the detectors' findings, and the sessions whose paths replay as tests">
</p>

> [!NOTE]
> Version 0.1. It runs inside your agent: Claude Code, or any client of Agent Plugins 1.1. The
> plugin's MCP server needs Node 20 or later.

## Quick start

1. Add the plugin in Claude Code:

   ```
   /plugin marketplace add localixai/plugins
   /plugin install test-anything@localix-lab
   ```

   Another Agent Plugins client installs this folder as it installs any plugin: it reads
   `plugin.json`, `mcp.json` and `skills/`.

2. Ask your agent to test the running app:

   > Test http://localhost:4173/ like a first-time user and like someone on a phone.

   It drives the app through the plugin's tools and gives you the report's path. The first start
   fetches Playwright once (about 10 MB) into the plugin's data folder, and the first page opened
   downloads Chromium once (about 300 MB) into the same folder.

3. After a change, ask it to replay what it recorded:

   > Replay the flows from the last run against the new build.

   The replay runs with no model and stops at the first step whose screen differs.

## What it does

| Feature            | What you get                                                                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Personas**       | Six ways of looking at an app to start from (first-time, power-user, careless, edge-states, phone, keyboard); your agent plays them or writes its own, one session each.                                                             |
| **Bug reports**    | Expected and actual, the steps, a full-size screenshot and a clip of the seconds before.                                                                                                                                             |
| **Detectors**      | Console errors, failed requests, links to missing pages, sideways overflow, unnamed controls, images with no alt, loading that never ends: found with no model after every step, in every replay, and at a phone's width on request. |
| **Flows**          | Every session is saved as steps found by role and accessible name, never by coordinates.                                                                                                                                             |
| **Replay**         | The flows run again with no model and stop at the first step whose screen differs, with the line and a screenshot. `update` records the checkpoints again after an intended change.                                                  |
| **Same each time** | The clock and every random source are fixed alike in recording and replay.                                                                                                                                                           |
| **One report**     | A single offline HTML file: counts by severity and source, every finding with its evidence, the sessions and their flows.                                                                                                            |
| **Desktop apps**   | A macOS app in a twin, each session in a fresh clone with `fresh`.                                                                                                                                                                   |

## How it works

```mermaid
flowchart LR
  agent["your agent"] --> mcp["test-anything MCP server"]
  mcp --> web["Chromium"]
  mcp --> mac["macOS twin + agent-desktop"]
  mcp --> run["run folder: flows, findings, clips"]
  run --> replay["replay (no model)"]
  run --> report["report.html"]
```

Your agent reads the app as an accessibility tree and acts by ref. The server records each action
as a locator and a checkpoint (the tree, the address and console errors once the screen stops
changing), and looks at the page after every step for what the detectors know. `replay` does the
steps by those locators and waits for each checkpoint. Which sessions to run, who to play in each
and when to stop is the agent's call.

## Measured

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

<sub>Source: [`results/2026-12-10-edge-states-and-phone-pass.md`](results/2026-12-10-edge-states-and-phone-pass.md), [`results/2026-12-10-detectors-and-package.md`](results/2026-12-10-detectors-and-package.md)
and [`results/2026-12-10.md`](results/2026-12-10.md), with every run and how to run it again.</sub>

## Documentation

| Page                                     | What it covers                                            |
| ---------------------------------------- | --------------------------------------------------------- |
| [The `test` skill](skills/test/SKILL.md) | The tools and how an agent tests with them                |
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
