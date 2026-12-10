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
  AI testers for any app. Personas explore a web app in Chromium or a macOS app in a twin and
  report bugs with a clip and a screenshot, detectors catch what needs no judgment, and every
  path they walk becomes a test that replays with no model. A Claude Code plugin and a command
  for Node 20 or later.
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
  <img src="assets/demo.gif" width="860" alt="A tour of one report: personas tested a shop, the counts by severity, the replay command, a bug with expected and actual and its screenshot, and the detectors' findings">
</p>

> [!NOTE]
> Version 0.1. Personas run on Claude Code (`claude -p`), which must be installed and signed in;
> the plugin needs Node 20 or later and npm on PATH.

## Quick start

1. Add the plugin in Claude Code:

   ```
   /plugin marketplace add localixai/plugins
   /plugin install test-anything@localix-lab
   ```

   Its first start fetches Playwright once (about 10 MB) into the plugin's data folder, and the
   first page it opens downloads Chromium once (about 300 MB) into the same folder. It says both.

2. Ask the agent to test your running app ("test http://localhost:4173/ like a first-time user")
   and it drives the app itself, or ask for personas and it runs the command the plugin carries
   (`scripts/test-anything` in the plugin's folder):

   ```sh
   test-anything run http://localhost:4173/ --personas first-time
   ```

   It prints the report's path (`runs/<time>/report.html`) and writes the persona's path to
   `tests/first-time.flow.json`.

3. Walk that path again, with no model, after any change:

   ```sh
   test-anything replay --tests tests
   ```

<details>
<summary>From source</summary>

With Bun, in this folder:

```sh
bun install
bun apps/cli/src/main.ts run http://localhost:4173/ --personas first-time
```

`bun run build` writes the bundle the plugin runs, `dist/main.js`.

</details>

## What it does

| Feature            | What you get                                                                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Personas**       | first-time, power-user, careless, edge-states, phone (390×844) and keyboard testers explore side by side, each in its own browser or twin.                                                                                           |
| **Bug reports**    | Expected and actual, the steps, a full-size screenshot and a clip of the seconds before.                                                                                                                                             |
| **Detectors**      | Console errors, failed requests, links to missing pages, sideways overflow, unnamed controls, images with no alt, loading that never ends: found with no model, in every run and replay, and at a phone's width after every web run. |
| **Flows**          | Every session is saved as steps found by role and accessible name, never by coordinates.                                                                                                                                             |
| **Replay**         | The flows run again with no model and stop at the first step whose screen differs, with the line and a screenshot. Exit code 1, so it fits CI.                                                                                       |
| **Same each time** | The clock and every random source are fixed alike in recording and replay.                                                                                                                                                           |
| **One report**     | A single offline HTML file: counts by severity and source, every finding, the replay command.                                                                                                                                        |
| **Desktop apps**   | A macOS app in a twin, each session in a fresh clone with `--fresh`.                                                                                                                                                                 |

## How it works

```mermaid
flowchart LR
  run["test-anything run"] --> c1["claude -p: persona"]
  c1 --> mcp["MCP driver + detectors"]
  mcp --> web["Chromium context"]
  mcp --> mac["macOS twin + agent-desktop"]
  mcp --> flow["flow.json + findings"]
  flow --> replay["test-anything replay (no model)"]
  flow --> report["report.html"]
```

Each persona is a headless Claude Code process with one MCP driver and no other tools. It reads
the app as an accessibility tree and acts by ref; the driver records each action as a locator and
a checkpoint (the tree, the address and console errors once the screen stops changing), and looks
at the page after every step for what the detectors know. `replay` does the steps by those
locators and waits for each checkpoint.

## Measured

Seeded bugs found of 8, two runs each (the task tracker once in the last row), with the detectors;
the last row ends with the phone pass. The task tracker was written after the prompts and
detectors were frozen and never used to tune them.

| Personas                          | Model  | Shop | Task tracker | False positives |   Cost a run |
| --------------------------------- | ------ | ---: | -----------: | --------------: | -----------: |
| first-time                        | Sonnet | 5, 6 |         5, 6 |               0 |   $0.11-0.17 |
| first-time, careless, keyboard    | Sonnet | 5, 5 |         6, 6 |               0 |   $0.33-0.38 |
| first-time                        | Haiku  | 4, 3 |         5, 6 |               1 | $0.008-0.014 |
| first-time, careless, edge-states | Sonnet | 7, 8 |            7 |               1 |   $0.38-0.50 |

| Replay, no model                                | Result                                               |
| ----------------------------------------------- | ---------------------------------------------------- |
| localix-flashcards, 37 recorded steps           | green twice, 16 s; a renamed button fails at step 15 |
| Shop, 4 flows (70 steps) on two regressions     | 8 of 8 fail at the first step that shows the change  |
| Calculator in a fresh macOS twin, 16 steps      | green twice; a regression fails at step 1            |
| Installed from the package on Node 20, 20 steps | green, 13 s, with three seeded bugs detected         |

<sub>Source: [`results/2026-12-10-edge-states-and-phone-pass.md`](results/2026-12-10-edge-states-and-phone-pass.md), [`results/2026-12-10-detectors-and-package.md`](results/2026-12-10-detectors-and-package.md)
and [`results/2026-12-10.md`](results/2026-12-10.md), with every run and how to run it again.</sub>

## Use

| Command                                                                    | What it does                                                                                                                                 |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `run <url> [--personas a,b] [--parallel 3] [--model sonnet] [--budget 40]` | Personas explore, then the phone pass (`--no-phone-pass`); report and flows. `--color-scheme dark` asks the app for its dark theme           |
| `run <url> --persona-file f.json` or `--brief "…"`                         | Your own testers beside or instead of the presets: a brief, a title, a viewport                                                              |
| `--detectors a,b\|none`, `--stuck-ms 10000`                                | Which detectors look, and how long a loading screen may last; on `run`, `replay` and `mcp`                                                   |
| `--merge-words 0.5`, `--merge-same-page 0.33`                              | How alike two reports must be to count as one bug; on `run` and `report`                                                                     |
| `run twin:<twin>:<App> --fresh`                                            | The same for a macOS app, each session in a clone of a stopped twin                                                                          |
| `replay [flow.json… \| --tests dir] [--base URL] [--timeout 5000]`         | Flows with no model; exit 1 on a failure                                                                                                     |
| `replay --update [--screenshots]`                                          | Records the checkpoints again (and baseline images)                                                                                          |
| `report <run folder>`                                                      | Writes the report page again                                                                                                                 |
| `mcp [url\|twin:…] [--out dir]`                                            | The driver over MCP for any agent: open, snapshot, act, wait_for, detect, findings, report_bug, replay; with no target, `open` names the app |
| `personas`, `version`                                                      | The personas; the version                                                                                                                    |

## Documentation

| Page                                     | What it covers                                            |
| ---------------------------------------- | --------------------------------------------------------- |
| [The `test` skill](skills/test/SKILL.md) | How an agent uses the command and the MCP tools           |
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
