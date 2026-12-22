# tokendoctor

A Claude Code plugin from Localix Lab: it replays a person's past sessions to show what each change
would have saved, applies only what they pick with a diff they approve, and puts any change back. Everything runs on their machine; the plugin
sends nothing anywhere. GitHub `localixai/plugins` (folder `plugins/tokendoctor`), page https://localix.ai/plugins/tokendoctor.

## Layout

| Path | What it is |
| --- | --- |
| `.claude-plugin/` | `plugin.json` (the plugin) and the icon; the marketplace is the hub's, `../../.claude-plugin/marketplace.json` |
| `skills/` | The slash commands: `sessions`, `optimize`, `audit`, `apply`, `dashboard` |
| `bin/` | `tokendoctor-*` commands the skills and hooks call; each is a thin entry into `lib/` |
| `lib/` | Everything that counts and decides: transcripts, replay, rules, the audit's docs, apply, undo |
| `hooks/` | The hooks module (`register.ts`) and the slide (`window.ts`) |
| `templates/` | The dashboard page, the status line, agent files the advice can write |
| `test/` | Node tests for `lib/`, `bin/` and `scripts/` (`npm test`); `*.property.test.mjs` check a property on generated inputs, `fuzz-*.test.mjs` a reader of untrusted input against a reference (seeded: `SEED=n`) |
| `tests/` | The hooks module's tests (`npm run test:mod`, through `claude plugin test`) |
| `scripts/` | `check` (the entry point), its checks (`check-*.mjs`), `setup`, the pinned tools (`tools.sh`), `docs-check.mjs`, `test-mod.mjs` |
| `config/` | Data the checks read: `layers.json`, `size-baseline.json`, `periodic-timers.json` |
| `../../.githooks/` | The hub's hooks: pre-commit and pre-push run the hub's `scripts/check`, which runs this one; wired by `scripts/setup` |
| `bench/` | The benchmark: real Claude Code on fixed tasks, scored by acceptance tests |
| `../../site/` | The hub's site, localix.ai/plugins: this plugin's page and docs are there |
| `llx/` | Not this repository: an ignored clone of another one, kept beside the work |

## Commands

| Command | |
| --- | --- |
| `scripts/check` | The one entry point (LS-GATE-1): the static checks, then `npm test`. Run it before calling a change done; the pre-push hook and CI run it. |
| `scripts/check --fast` | The static checks only, seconds (LS-GATE-2): file sizes, layers, timers, manifests, shellcheck, gitleaks. The pre-commit hook. |
| `scripts/check --all` | The default, then `docs` (Claude Code's current docs, network). Before a release. |
| `scripts/check --claude` | `validate` and `mod`, which start `claude`: ask first (T4). |
| `scripts/check --only NAME[,NAME]` | One check by name (`--list`); a failure names the one to rerun. |
| `scripts/setup` | Wires the git hooks in `.githooks/` (LS-GATE-3); `npm install` runs it. |
| `npm test` | `lib/`, `bin/` and `scripts/`, the Node tests. |
| `npm run test:mod` | The hooks module, on a copy of the plugin without `bench/tasks`. Needs `claude`. |
| `npm run validate` | `claude plugin validate . --strict`: the manifests, and the hooks module and `tests/` type-checked against the running Claude Code's types. Passes; keep it so (import a plugin file without its `.ts` suffix, and build the engine's values in full, as `tests/register.test.ts`'s helpers do). |
| `claude --plugin-dir .` | Try the working tree in a real session without installing it. |

shellcheck and gitleaks are pinned in `scripts/tools.sh` and fetched once, checked by SHA-256. The
site has its own commands in `site/` (`npm run check` before a push that touches it).

## Rules

Each rule has an id, the lab's rule it carries out (`standard/README.md` in the workspace), and what
checks it; "review" means nothing does yet.

| Id | Rule | Checked by |
| --- | --- | --- |
| T1 (LS-EVID-1) | **Numbers come from measurement.** Every figure on the README and the site is from a real run (`bench/`, or `tokendoctor-replay` over real sessions), and the README's table says which. Change a number only with the run that supports it. The line is "See where your Claude Code tokens go"; the same words are in `package.json`, `.claude-plugin/plugin.json`, `marketplace.json`, the README and the site. (It was "up to 38% less" until Claude Code made the 400K window its own default, 2.1.334: a saving a person already has is not ours to promise.) | review; the manifests' copies: `scripts/check-manifests.mjs` |
| T2 (LS-EVID-1) | **Every benchmark run is recorded,** stopped and failed ones too: keep `bench/results/<run>/run.json` (with a note on what was stopped and why), then regenerate `bench/HISTORY.md` (`bun bench/run.ts --history`). Never delete a result folder. | review |
| T3 | **The baselines are fixed.** Claude Code without tokendoctor is measured once, in `bench/baselines.json`. `run.ts` runs only tokendoctor's arm by default; run `--arm factory` or `--arm advised` again only when Claude Code or the model changes, and only when asked. | review |
| T4 | **Few model runs, never in bulk.** No loops of model evaluations to tune a rule: read transcripts deterministically. At most 3 `claude -p` at once, with `--strict-mcp-config --no-session-persistence` (ten at once froze a 24 GB laptop). Ask before a run that starts Claude processes. | review |
| T5 (LS-EVID-1) | **The demo is a real recording** of a real session with real data, made with asciinema (`site/scripts/RECORDING.md`). Never stage one. Check the cast for private data before it ships. | review |
| T6 (LS-SEC-2) | **Nothing leaves the machine.** No telemetry. tokendoctor's own network calls are Claude Code's docs for the audit (a day's cache) and, when the person turns keepalive on, the one-word fork it sends through Claude Code. A transcript's paths and account details stay out of the repo (`bench/results/*/*/` is ignored for that reason); no key or token is committed. | `test/private.test.mjs`; gitleaks (`scripts/check --only secrets`) |
| T7 | **Every change can be put back.** Whatever `apply` writes, `undo` lists and restores; a new kind of change ships with its undo and a test of both. A write never follows a link at its target. | `test/apply.test.mjs` |
| T8 | **Claude Code's names are checked, not remembered.** A settings key or variable the audit names goes through `npm run docs:check` before release. | `scripts/check --all` (`docs`) |
| T9 (LS-SEC-1) | **Untrusted text stays data.** A transcript, a payload or a setting never reaches a shell unquoted or `$(( ))` unless it is digits; root never runs code a person can rewrite (`tokendoctor-org-install` prints plain `sudo` commands, and as root runs only from a root-owned tree). | `test/statusline.test.mjs`, `test/orginstall.property.test.mjs` |
| T10 (LS-EVID-7) | **The slide never changes what has not run, nor what the person wrote.** It shortens results and the inputs of calls that already have a result; a call still in flight goes back byte for byte, and so do the words of every prompt (a slide that removes turns puts its card before the first prompt it keeps, never inside one). | `tests/window.test.ts` (`npm run test:mod`) |
| T11 (LS-REPO-1) | **A file holds at most 300 lines of code.** Files over it before the rule are counted in `config/size-baseline.json`, which only shrinks (LS-GATE-6). | `scripts/check-files.mjs` |
| T12 (LS-ARCH-1) | **Layers.** `lib/` is the core and imports only Node and itself; `bin/` and `hooks/` sit on it; the table is `config/layers.json`, and a new folder takes its row first. | `scripts/check-layers.mjs` |
| T13 (LS-EVT-1) | **No periodic timer.** Work starts from an event or a timer for one known moment (the keepalive's next ping); a `setInterval` needs its row and reason in `config/periodic-timers.json`. | `scripts/check-timers.mjs` |
| T14 (LS-GATE-1, LS-GATE-3, LS-GATE-4) | **One entry point.** `scripts/check` runs by hand, in the hooks and in CI; CI calls it, not its own commands. | `.github/workflows/ci.yml`, `.githooks/` |
| T15 (LS-DOC-5) | **A behaviour change updates the README and the CHANGELOG** ("Unreleased") in the same change. | review |

## Releasing

Bump `version` in `package.json` and `.claude-plugin/plugin.json` together (`scripts/check` fails while they differ), run `scripts/check --all`, move the changelog's
**Unreleased** under the version, commit "release x.y.z: ...", tag `tokendoctor-vx.y.z` and push. A person
updates with `claude plugin marketplace update localix-lab`.
