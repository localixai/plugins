# AGENTS.md — demo-anything

The guide for any agent working on demo-anything, the plugin that films a demo of an app from a
scenario. It lives in the Localix Lab plugins hub (`experimental/demo-anything/`, the hub's own rules
are in its root `AGENTS.md`), starts from the lab's TypeScript monorepo template and meets the lab's
engineering standard (`LS-` ids). How to use the product is in `skills/demo/SKILL.md`.

## Design

- **Tools, not a script (D1).** The plugin hands the agent composable primitives (inspect, check,
  record, edit, render, frames) and our taste as parameters with defaults, never a fixed
  procedure or a hard-coded constant it cannot change, so a better model can make a better film.
  The automatic edit is the default and every part of it can be printed, replaced and re-rendered
  without filming again (`packages/contracts/src/edit.ts`).
- The capture choice is measured, not assumed: CDP screencast with Chromium's own device scale
  forced (`apps/cli/src/browser.ts`), since emulating the scale gives frames at CSS size and
  `recordVideo` gives 25 fps (`examples/results.json`).

## Layout

| Path                                 | Layer | What it is                                                                                                                                |
| ------------------------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `source/`                            |       | The TypeScript workspace the bundles are built from: `packages/`, `apps/`, `config/` and the checks' scripts below are in it. A `package.json` and a lock file at the plugin's top would make Claude Code warn at install |
| `packages/contracts`                 | 0     | The scenario (steps, targets, output), the timeline a recording leaves, and the edit                                                      |
| `packages/core`                      | 1     | Sans I/O: the scenario and edit parsers, human timing, camera plan, cuts (time map), caption life and places, the ffmpeg graph            |
| `apps/cli`                           | 2     | The engine behind the tools: Playwright (play, screencast, inspect), twin, ffmpeg; built to `dist/demo.js`                       |
| `apps/plugin`                        | 2     | The plugin's way in: the launcher (Playwright fetched and checked on first start), its ESM resolve hook, the MCP server; built to `dist/` |
| `dist/`, `assets/inter.woff2`        |       | The committed bundles the installed plugin runs; `bun run build` writes them, `check:bundle` proves they are the sources                  |
| `plugin.json`, `mcp.json`, `skills/` |       | The Agent Plugins 1.1 plugin: manifest, the MCP server, the `demo` skill; `.claude-plugin/` and `.mcp.json` the same for Claude Code      |
| `fixtures/notes`                     |       | A small notes app to film, with its scenario                                                                                              |
| `examples/`                          |       | Scenarios the README's films were made from, `notes/demo.gif`, and `results.json`, the measured figures the README cites                  |
| `docs/`, `assets/logo*.svg`          |       | The docs, a page a file, which the hub's site draws on localix.ai/plugins/docs/demo-anything; the logo |
| `config/`, `scripts/`                |       | The layer map, the ratchet, the checks, the bundle build                                                                                  |

## Commands

- `scripts/check` (`--fast`, `--ci`, `--all`): the one entry point, the hub's `scripts/check
  demo-anything` runs it. `--ci` needs no browser, ffmpeg or twin; `--all` adds a real
  recording through the committed launcher and `claude plugin validate --strict`.
- `bun install` in `source/`: the dependencies (no hooks: the hub's `.githooks` own them).
- `bun run build` in `source/`: the committed bundles, after any change to `apps/` or `packages/` or the skill.
- `bun test <file>` in `source/`: one test file.
- `bun source/apps/cli/src/main.ts record fixtures/notes/demo.json --out /tmp/notes`: films the fixture
  from the sources.
- `claude --plugin-dir experimental/demo-anything` from the hub: the working tree in a real session.

A change to the camera, the edit or the render says what it does to the films: render the examples again
and look at `sheet.png` at full size.

## Rules

Each rule has a local id and the lab's. "Checked by" names what holds it; **review** means nothing
does yet, and a reviewer holds it.

| Id  | Lab id                          | Rule                                                                                                                                      | Checked by                                                                        |
| --- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| S1  | LS-ARCH-1                       | Every workspace has a place in `config/layers.cjs`.                                                                                       | `scripts/check-layers.ts`                                                         |
| S2  | LS-ARCH-2, LS-DEP-1             | A workspace depends only on lower workspaces it `uses` and the npm packages it lists.                                                     | `scripts/check-layers.ts` (manifests), dependency-cruiser (imports)               |
| S3  | LS-ARCH-3                       | No import cycle.                                                                                                                          | dependency-cruiser `LS-ARCH-3-no-cycle`, oxlint `import/no-cycle`                 |
| S4  | LS-CORE-1, LS-CORE-3            | Layers 0 and 1 import no runtime built-in and name no runtime, clock, randomness or timer.                                                | dependency-cruiser `LS-CORE-1-no-runtime`; `scripts/check-quality.ts` (`core-io`) |
| S5  | LS-TYPE-3                       | No `switch` and no kind compared to a string: a registry typed over the union.                                                            | `scripts/check-quality.ts` (`switch`, `kind-literal`)                             |
| S6  | LS-TYPE-4                       | A closed set is one `as const` array and its union; no TS `enum`.                                                                         | `scripts/check-quality.ts` (`ts-enum`)                                            |
| S8  | LS-GATE-6                       | A rule the code does not meet yet is a ratchet whose baseline only shrinks.                                                               | `scripts/ratchet.ts`                                                              |
| S9  | LS-EVT-1                        | No periodic timer without its listed reason.                                                                                              | `scripts/check-timers.ts`                                                         |
| S10 | LS-EVID-2, LS-EVID-8, LS-REPO-3 | Tests live in their workspace's `tests/`, named for their kind; none focused or switched off.                                             | `scripts/check-test-layout.ts`                                                    |
| S11 | LS-EVID-3, LS-EVT-2             | The camera's crop stays inside the frame and moves smoothly; printed ffmpeg expressions equal their functions; the time map is monotonic. | `packages/core/tests/*.property.test.ts` (fast-check)                             |
| S20 | LS-EVID-3                       | At rest the camera cuts no line of text or control it recorded at the action; it holds still through actions that are 500 ms apart.       | `packages/core/tests/fit.property.test.ts`, `camera.property.test.ts`             |
| S12 | LS-REPO-1, LS-DOC-3             | At most 300 lines of code a file; every file opens with a `/**` header.                                                                   | `scripts/check-files.ts`; oxlint `max-lines`                                      |
| S13 | LS-REPO-2, LS-TYPE-6            | At most 80 lines a function, 4 parameters, depth 4, complexity 15.                                                                        | oxlint                                                                            |
| S14 | LS-ERR-1, LS-TS-2               | No `any`, no non-null assertion, no floating promise; the lab's format.                                                                   | oxlint `--type-aware`, oxfmt                                                      |
| S15 | LS-TS-1                         | `tsconfig.json` is strict, with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.                                              | `tsc -p tsconfig.json`                                                            |
| S16 | LS-DEP-2, LS-DEP-5              | Exact versions and a committed `bun.lock`; no unused file, export or dependency.                                                          | `bunfig.toml`; knip                                                               |
| S17 | LS-GATE-1, LS-GATE-3, LS-GATE-4 | The hub's hooks and CI call `scripts/check`, nothing of their own.                                                                        | the hub's `.githooks/`, `.github/workflows/ci.yml`                                |
| S18 | LS-TS-3                         | Input from outside is parsed at the adapter; the core takes parsed types.                                                                 | **review**                                                                        |
| S19 | LS-DEP-1                        | The command runs on Node 20.6 or newer: the CLI's and the plugin's sources use Node's APIs (`apps/cli/src/sys.ts`), never Bun's.          | `apps/cli/tests/runtime.test.ts`                                                  |
| S21 | LS-GATE-1                       | The committed bundles are the sources built; the plugin installs with no build and no npm publish.                                        | `scripts/build.ts --check` (`check:bundle`)                                       |
| S22 | LS-DEP-1                        | The launcher fetches the Playwright the CLI is built against, into the plugin's data folder, and says so on stderr.                       | `apps/plugin/tests/runtime.test.ts`                                               |
| S23 | LS-TS-3                         | An edit is parsed whole: every unknown key and out-of-range number is named; any shot list keeps every crop inside the view.              | `packages/core/tests/edit.test.ts`                                                |

The whole standard: `standard/README.md` in the lab's workspace repository.
