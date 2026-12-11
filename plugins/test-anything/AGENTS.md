# AGENTS.md — test-anything

The guide for any agent working on test-anything, one plugin of the Localix Lab hub
(`localixai/plugins`; the hub's own rules H1–H5 are in its root `AGENTS.md`). The folder is its own
product (H3): code, tests, guide, changelog and version live here, and nothing is read from another
plugin's folder. It started from the Localix Lab TypeScript monorepo template and meets the lab's
engineering standard (`LS-` ids).

## Design

The tools are primitives an agent composes; the defaults are presets, never the only way. The MCP
server takes its tools in any order (`open` first is the one requirement), personas are presets
beside a persona file or a brief of the caller's own, every detector can be switched off or run on
demand, and every threshold (the loading wait, the merge bars) is a parameter with our value as its
default. `run` is a convenience built on the same primitives. The skill describes what the tools
can do and what good evidence is; it prescribes no procedure beyond safety, because each model
that drives it will test better than the last.

## Layout

| Path                                         | Layer | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/contracts`                         | 0     | Flows, steps, locators, checkpoints, findings (reported and detected), runs; `parseFlow` for flow files                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `packages/core`                              | 1     | Sans I/O: snapshot text, locator rules, checkpoint comparison, the detectors' rules, report model and page (a persona's report of a detected finding joins it, `repeat.ts`)                                                                                                                                                                                                                                                                                                                                                                                                |
| `apps/cli`                                   | 2     | The MCP server (the acting tools in `tools.ts`, the inspecting ones in `inspect-tools.ts`, the run folder in `run-folder.ts`): web driver (Playwright, detectors in `web/watch.ts`, fixed clock and seed in `web/determinism.ts`), macOS driver (twin + agent-desktop), the phone pass (`phone-pass.ts`), replay, report writer                                                                                                                                                                                                                                            |
| `apps/cli/src/matrix/`                       | 2     | The device matrix: the engine (`run.ts`), the lanes in one registry (`lanes.ts`: `browser.ts` Chromium, Edge and Android Chrome, `simulator.ts` Safari in an iOS Simulator, `windows.ts`, `android.ts` with its device handling in `android-host.ts`), the contact sheet's file (`sheet-file.ts`), the `matrix` and `devices` tools (`tool.ts`) and `test-anything matrix` (`cli.ts`). Presets, geometry rules and the sheet's page are the core's (`devices.ts`, `geometry.ts`, `sheet.ts`); the measuring in the page is `web/geometry.ts`, emulation `web/emulation.ts` |
| `fixtures/buggy-shop`, `fixtures/team-tasks` |       | Two apps with eight seeded bugs each (`SEEDED.md`, never served); the shop has regression variants. The prompts and detectors were never tuned on `team-tasks`. `layout-lab` is a third, six seeded layout faults for the device matrix                                                                                                                                                                                                                                                                                                                                    |
| `scripts/serve-fixture.ts`                   |       | Serves a fixture, optionally as a variant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `plugin.json`, `mcp.json`                    |       | The Agent Plugins 1.1 manifest (its version is the product's) and the MCP server it starts; `.claude-plugin/plugin.json` and `.mcp.json` are the same for Claude Code                                                                                                                                                                                                                                                                                                                                                                                                      |
| `skills/test/`                               |       | The `test` skill: what the tools can do, ways to work, the quality bar; `references/personas.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `scripts/test-anything`                      |       | The MCP server's launcher: runs the bundle from the plugin's data folder, where it fetches Playwright once, checked against pinned sums                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `scripts/build.ts`, `dist/main.js`           |       | The bundle the plugin runs, one file for Node 20 or later; built and committed, held to the sources by `scripts/check`                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `scripts/check`                              |       | The one entry point in the hub's modes (`--fast`, the default, `--all`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `results/`                                   |       | Measured runs; the README's figures come from here only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `config/layers.cjs`                          |       | Which workspace may depend on which: the one table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

A matrix lane is a new entry in `matrix/lanes.ts` over `LaneName`; the geometry detectors (`GEOMETRY_DETECTORS`) are off unless a session or the matrix names them, so the default seven and their measured results do not move.

Drivers implement `Session` (`apps/cli/src/driver.ts`) and sit in one registry
(`apps/cli/src/session.ts`); a new target is a new driver there, never a branch in a caller.
Runs write to `runs/` (ignored).

## Commands

- `scripts/check`: every gate and the types, the bundle against the sources, the unit tests. No
  browser, twin or claude, so Linux CI runs it (with Bun). Before a change is called done.
- `scripts/check --fast`: the gates and the bundle, seconds; the hub's pre-commit hook.
- `scripts/check --all`: also every test with Chromium and `claude plugin validate --strict`.
- `bun test <file>`: one test file.
- `bun run build`: the bundle `dist/main.js`, committed with the change that moved it.
- `claude --plugin-dir plugins/test-anything` from the hub's root: the working tree in a session.
- A release is the hub's `scripts/release.mjs test-anything <version>` (H4); the check takes the
  new version into the bundle.

## Rules

Each rule has a local id and the lab's. "Checked by" names what holds it; **review** means nothing
does yet, and a reviewer holds it.

| Id  | Lab id                          | Rule                                                                                            | Checked by                                                                        |
| --- | ------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| S1  | LS-ARCH-1                       | Every workspace has a place in `config/layers.cjs`.                                             | `scripts/check-layers.ts`                                                         |
| S2  | LS-ARCH-2, LS-DEP-1             | A workspace depends only on lower workspaces it `uses` and the npm packages it lists.           | `scripts/check-layers.ts` (manifests), dependency-cruiser (imports)               |
| S3  | LS-ARCH-3                       | No import cycle.                                                                                | dependency-cruiser `LS-ARCH-3-no-cycle`, oxlint `import/no-cycle`                 |
| S4  | LS-CORE-1, LS-CORE-3            | Layers 0 and 1 import no runtime built-in and name no runtime, clock, randomness or timer.      | dependency-cruiser `LS-CORE-1-no-runtime`; `scripts/check-quality.ts` (`core-io`) |
| S5  | LS-TYPE-3                       | No `switch` and no kind compared to a string: a registry typed over the union.                  | `scripts/check-quality.ts` (`switch`, `kind-literal`)                             |
| S6  | LS-TYPE-4                       | A closed set is one `as const` array and its union; no TS `enum`.                               | `scripts/check-quality.ts` (`ts-enum`)                                            |
| S8  | LS-GATE-6                       | A rule the code does not meet yet is a ratchet whose baseline only shrinks.                     | `scripts/ratchet.ts`                                                              |
| S9  | LS-EVT-1                        | No periodic timer without its listed reason.                                                    | `scripts/check-timers.ts`                                                         |
| S10 | LS-EVID-2, LS-EVID-8, LS-REPO-3 | Tests live in their workspace's `tests/`, named for their kind; none focused or switched off.   | `scripts/check-test-layout.ts`                                                    |
| S11 | LS-EVID-3                       | Checkpoint comparison: a tree matches itself, refs never matter, a change is found at its line. | `packages/core/tests/checkpoint.property.test.ts` (fast-check)                    |
| S12 | LS-REPO-1, LS-DOC-3             | At most 300 lines of code a file; every file opens with a `/**` header.                         | `scripts/check-files.ts`; oxlint `max-lines`                                      |
| S13 | LS-REPO-2, LS-TYPE-6            | At most 80 lines a function, 4 parameters, depth 4, complexity 15.                              | oxlint                                                                            |
| S14 | LS-ERR-1, LS-TS-2               | No `any`, no non-null assertion, no floating promise; the lab's format.                         | oxlint `--type-aware`, oxfmt                                                      |
| S15 | LS-TS-1                         | `tsconfig.json` is strict, with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.    | `tsc -p tsconfig.json`                                                            |
| S16 | LS-DEP-2, LS-DEP-5              | Exact versions and a committed `bun.lock`; no unused file, export or dependency.                | `bunfig.toml`; knip                                                               |
| S17 | LS-GATE-1, LS-GATE-3, LS-GATE-4 | The hub's hooks and CI call `scripts/check` in a mode, nothing of their own.                    | the hub's `.githooks/`, `.github/workflows/ci.yml`                                |
| S19 | LS-GATE-1                       | `dist/main.js` is the bundle of these sources; the launcher's Playwright is the CLI's.          | `scripts/check`                                                                   |
| S18 | LS-TS-3                         | Input from outside is parsed at the adapter; the core takes parsed types.                       | **review**                                                                        |

The whole standard: `standard/README.md` in the lab's workspace repository.
