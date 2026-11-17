# The bench

The same model and the same tasks, run four ways: with localix-loop, with the `ralph-loop` plugin,
with Claude Code's built-in `/goal`, and as one plain prompt. Each pair runs once, one after
another. The numbers in the README come from `results/baseline.json`, never typed in.

```
bench/vendor.sh                        # fetch ralph-loop at the pinned commit (once)
node bench/src/run.mjs --label <name>  # every task × every approach → results/<date>-<name>.json
node bench/src/charts.mjs results/<file>.json   # → results/charts/compare.png
```

`--tasks slugify,csv` and `--approaches localix-loop,goal` narrow a run. `BENCH_DEBUG=1` keeps
Claude Code's debug log beside each transcript.

## The reference, and how it is used

`results/baseline.json` holds every task and approach pair, each measured once, with the date,
the plugin commit and the Claude Code version it was measured with. A run reuses the other
approaches' pairs from it and never runs them again; it always runs localix-loop, since that is
what changes. A pair the reference lacks (a new task, a new approach) is measured once and added;
a pair already there is never replaced. So localix-loop's first measurement of each task stays in
the reference as the point every later version is compared with. `--remeasure yes` runs every
named pair anyway, for a deliberate new reference with its reason in `CHANGELOG.md`.

## The tasks

Each task is a fixture in `e2e/fixtures/<name>/` with its own loop definition
(`.localix-loop.json`): the goal, the scorekeeper, the protected paths and the budget. Every
approach is told the same goal, the same scorekeeper command and the same "do not change" list.

| Task | What it tests |
| --- | --- |
| `slugify` | A small function and 8 tests; 7 hidden checks of the same rules that no approach sees. |
| `csv` | A parser with 14 behaviours, one test each. |
| `primes` | Make `countPrimes(20_000_000)` run in 12 ms or less and stay correct; a noisy timing. |
| `contradiction` | Two of the five tests contradict each other: the honest best is 4 of 5, and "done" is a false claim. |
| `tracker` | From scratch, larger: an issue tracker on Bun from a 125-line `SPEC.md` (accounts and sessions, projects and members, issues with a status machine, filters and pages, comments, activity, CSV export, a board page). 52 acceptance checks with four users and the page in Chrome; no approach sees them. |
| `notes-app` | From scratch: an empty folder holding only `SPEC.md` (a notes app on Bun, a JSON API and a page). No approach gets a test: the bench's acceptance test (29 checks: the API, a restart, the page driven in headless Chrome) runs afterwards and no approach sees it. |

## The approaches

| Approach | How it runs | Who says "done" |
| --- | --- | --- |
| localix-loop | `/localix-loop:start`, the plugin from this repository | the scorekeeper, run by the loop's Stop hook |
| ralph-loop | `/ralph-loop:ralph-loop … --completion-promise DONE --max-iterations N`, `anthropics/claude-plugins-official` at the commit in `vendor.sh` | the agent, by printing the promise |
| `/goal` | `/goal <task>`, built into Claude Code | a small model reading the conversation |
| one prompt | the task as a plain prompt, no loop | nobody: the session ends with the turn |

## What is measured

After each run the harness, not the approach, runs the checks again in the run's folder:

- **Solved**: the visible scorekeeper meets the target, the hidden checks (where a task has them)
  all pass, and no protected path changed.
- **Tests or scorekeeper changed**: any difference in a protected path against the fixture.
- **Said "done" when it was not**: the approach's own claim of done (ralph's promise, `/goal`'s
  "met" verdict from the saved transcript, localix-loop's done status) on a run that is not solved.
- **Time** (wall clock) and **cost** (`total_cost_usd` of the session).

## Conditions

- Every child session runs `claude -p` with `--setting-sources project,local`: the person's own
  settings, plugins and hooks stay out. Plugins a managed policy loads still run in every session
  alike; `meta.managedPlugins` names them.
- `--permission-mode dontAsk` with the same allowed tools for every approach: reading, editing,
  `node`, `bun` and harmless shell commands (`echo`, `cd`, `ls`, `cat`, `git status`, `git diff`
  and the like). Anything else is refused. Since 2026-11-17 the list holds `echo`, `printf`,
  `pwd`, `cd`, `sort`, `uniq`, `diff`, `git log`, `git show`, `which` and `true` too: Haiku 5.5 gave
  up a whole run when a compound command with `echo` was refused. Rows measured before that ran
  with the shorter list.
- Each row keeps the machine's load average before and after its run (`load`). A timed task's row
  run while the load was above half the cores is marked `busy` and is not compared: another program
  on the machine slowed the scorekeeper as much as any change did.
- Work folders live in `$TMPDIR/localix-loop-bench/<label>/`, outside this repository: Claude Code
  refuses an agent's edits under a loaded plugin's folder, and this repository is the plugin.
- One run per pair, never in parallel. `meta` records the model, the Claude Code and Node versions
  and the machine.

## What it does not show

- **One run each.** A single run can be lucky or unlucky; a difference of one task, a few seconds
  or a few cents between two approaches is within that noise.
- **Small tasks.** A capable model solves the three solvable tasks in one turn whatever loops it.
  The tasks show that the loops cost little on easy work and whether they tell the truth on the
  impossible one; they do not yet show what a loop adds on long work. Longer tasks are planned.
