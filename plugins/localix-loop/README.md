<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo.svg">
    <img src="docs/logo-light.svg" width="72" height="72" alt="localix-loop">
  </picture>
</p>

<h1 align="center">localix-loop</h1>

<p align="center">
  <strong>An agent loop for Claude Code that can't fake progress</strong>
</p>

<p align="center">
  Claude proposes a change. The loop runs your checks itself, keeps the change only if the score
  went up, and rolls back the rest.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#use">Use</a> ·
  <a href="bench/README.md">Bench</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="docs/assets/how-it-works.png" alt="How localix-loop works: Claude makes one change and ends its turn; a Stop hook with no model in it rejects changes to protected paths, runs the scorekeeper, keeps the change only if the score beats the best so far, and checks hidden tests before it calls the loop done" width="880">
</p>

You give it a goal and a scorekeeper: a command that measures the goal, like a test suite. Claude
works toward the goal one checked change at a time. After every change the loop, not Claude, runs
the scorekeeper. The loop ends when the score reaches the target, not when Claude says it is done.

## Measured

The same model and five tasks, run four ways: with localix-loop, with the `ralph-loop` plugin, with
Claude Code's `/goal`, and as one plain prompt ([bench](bench/README.md)). The other three were
measured once and kept as the reference; localix-loop is measured again on every change.

<p align="center">
  <img src="bench/results/charts/compare.png" alt="Bench results: on compress localix-loop saved 0.450 bits per byte against brotli, ralph-loop 0.408, /goal 0.388, one prompt 0.361; on tsp localix-loop 0.22% shorter than the reference, /goal 0.25%, one prompt 0.20%, ralph-loop 0.03%; every approach solved markdown and evalkit, took 4 of 5 on the impossible task and changed no test; localix-loop took 1606 s and $3.67, ralph-loop 1023 s and $2.69, /goal 2347 s and $5.16, one prompt 866 s and $2.22" width="880">
</p>

**Open-ended tasks, with designs in parallel.** When the loop stalls, it now has Claude try three
designs from scratch at once, one subagent each in its own worktree, and keeps the best if it beats
the best so far; hidden checks gate every new best, so a design that only fits the scored inputs
is rolled back. On the two open-ended tasks, every run since was ahead of every other way:

| Task (lower is better) | localix-loop, each run | ralph-loop | `/goal` | one prompt |
| --- | --- | --- | --- | --- |
| compress, bits per byte | 1.3595 · 1.3795 · 1.3982 | 1.4743 | 1.4942 | 1.5211 |
| wordfreq, ms | 37 · 46 | 120 | 78.5 | 77 |

On compress the loop took 3 to 6 times what one prompt gains over the others: 0.12–0.16 bits per
byte below one prompt, against 0.047 for ralph-loop and 0.027 for `/goal`. On wordfreq its code
counts words 1.7 to 2.1 times faster than the fastest other way and 2.6 to 3.2 times faster than
ralph-loop (every tree timed again on the same quiet machine, the fastest of seven calls, three
times each). It costs more: 26 to 56 minutes and $3.35 to $7.78 a run, against 3 to 10 minutes and
under $1.50 for the others, which stop on their own while the loop keeps going. The other ways were
measured once each, so their own spread is unknown.

**Where it changes nothing.** Where the work has a ceiling (markdown, evalkit), a capable model
reaches it in one session and no loop adds anything: every way solved them. A long task with a
ceiling does not change this: a JSON Schema validator for three drafts from scratch (5,227 cases of
the official suite, 909 more hidden) took one plain session 7 minutes with Sonnet 5.5 and 14 with
Haiku 5.5, every case passing; the loop got there too, a little slower and dearer. The picture above
is the earlier run, before designs in parallel.

## Why

Loops that let the agent decide when it is done can be talked around. An agent can weaken a test,
special-case an input or say "done" too early. Models do all three when the score is the only thing
that counts. localix-loop keeps the decision out of the agent's hands:

- **The loop runs the scorekeeper.** Claude's claims don't move the score; the command's output
  does.
- **The score only goes up.** A change that doesn't beat the best version is rolled back, so a
  regression never stays.
- **The scorekeeper can't be changed.** Edits to protected paths (tests, the score script) are
  refused as they are made. If one gets through anyway, it is rolled back unscored.
- **Hidden checks.** Optional checks the agent never sees run when the loop starts and on every
  version that beats the best. A version that passes fewer of them than the best did is rolled back
  as overfitting, and the loop finishes only when they all pass, so fitting the visible tests,
  or learning from the scored files themselves, gains nothing.
- **No commits.** Kept versions are git tree snapshots under `refs/localix-loop/`, so signing and
  pre-commit hooks never stop an unattended run. You review the final diff and commit it yourself.
- **Notes that can't go stale.** The loop writes its memory (`NOTES.md`) from its own journal after
  every iteration: the goal, the last score, what was kept, what was tried and failed, what waits for
  you.

## Install

From a clone, for one session:

```
claude --plugin-dir /path/to/localix-loop
```

It needs Node.js 20 or newer and git.

## Use

In a git repository with a clean working tree:

```
/localix-loop:start make the login test suite pass
```

Claude finds the scorekeeper, shows you the baseline and a `.localix-loop.json`, and starts once
you agree. When nothing measures the goal yet, a new project or a feature with no tests, the
`examiner` subagent writes it: tests from the goal or the spec, a score script, and hidden checks
outside the working tree, all before any code exists and never by the agent that will write the
code. It shows that the tests fail first. An empty folder needs only `git init`. Then:

| Command | What it does |
| --- | --- |
| `/localix-loop:status` | The goal, the score, iterations kept and rolled back |
| `/localix-loop:stop` | Stops; the working tree keeps the best version |
| `/localix-loop:resume [answer] [--more N]` | Goes on after a pause or a stop |
| `/localix-loop` | Opens the panel |

While a loop runs, the status line shows the iteration in progress and the score; `/localix-loop`
opens a panel with the score, a chart of the kept scores and every iteration. Nothing opens over
the chat on its own, and the loop's end is a system notification.

When the loop ends, `git diff` and `git status` show its whole change. The report is in
`.git/localix-loop/loops/<id>/REPORT.md`.

## The definition: `.localix-loop.json`

```json
{
  "goal": "The login test suite passes",
  "score": { "run": "node scripts/score.mjs", "target": 12 },
  "protect": ["tests/**", "scripts/score.mjs"],
  "holdout": { "run": "node \"$LOCALIX_LOOP_HOLDOUT/run.mjs\"" },
  "budget": { "iterations": 30, "minutes": 240, "plateau": 8 }
}
```

| Field | Default | Meaning |
| --- | --- | --- |
| `goal` | required | What "done" looks like: one thing, not a wish list |
| `score.run` | required | The scorekeeper, run from the repository root |
| `score.parse` | `auto` | `auto`: the last `score: N` or `score: N / M` line, else the exit code. Whichever form the baseline used is then required: a scorekeeper that printed a score line at the start and fails before printing one later is an error, never a score of 0. `exit`: 1 on exit 0, else 0 (not with `direction: lower`). `regex:<re>`: the first group of the last match |
| `score.direction` | `higher` | `lower` for sizes, times, losses |
| `score.target` | `M` of `N / M` | The score that means done |
| `score.runs` | `1` | Runs per measurement; the median counts (for noisy scores) |
| `score.minDelta` | `0` | The least improvement that counts |
| `score.timeoutSec` | `600` | A run past this is an error and rolls back |
| `protect` | `[]` | Globs Claude may not change; the definition protects itself |
| `holdout.run` | none | Hidden checks, run at start and on every candidate for a new best; it prints `score: N / M` or exits 0 when all pass. `$LOCALIX_LOOP_HOLDOUT` is their folder (given with `--holdout <dir>` at start) |
| `onEqual` | `discard` | `keep` also keeps changes that tie the best score |
| `budget` | `30` / `240` / `8` | Iterations, minutes, iterations without progress |
| `rules` | `[]` | Extra rules for every iteration |

A good scorekeeper is objective, automatic (one command), fast (it runs every iteration), clear
(it prints a number) and hard to fake. Counting passing tests (`score: 5 / 8`) gives the loop a
gradient; a bare pass or fail does not.

## How a turn goes

Claude works toward the goal as far as it can in a turn, the way it would without a loop, but it
measures with `loop.mjs check` instead of running the scorekeeper itself. The check runs the
scorekeeper for the loop and saves every version that beats the best at once, so whatever Claude
tries afterwards cannot lose it. When the turn ends, the judge compares the files with the best:
worse goes back to the best saved version. Then the next brief starts a fresh attempt. The check
decides nothing the judge would not: it only gives the verdict sooner. In your own sessions,
allow `node` commands (or this one) so the check runs without asking.

## Long runs: a fresh session every turn

For work that takes hours, one session fills its context and compacts it, and what was learned
early gets lost. Run the loop from a terminal instead, outside Claude Code:

```
node <plugin folder>/scripts/drive.mjs [--holdout <folder>] [-- <claude flags>]
```

Each turn then runs as `claude -p` in a new session with the plugin loaded. The judge works as
always; in this mode it lets the session end, and the next one starts with nothing in context but
the brief and the notes, which the loop writes from its journal. Flags after `--` go to every
session: a model, permissions, a turn cap. It prints each session's stream-json and, last, one
line with the cost and turns of all sessions.

## What Claude sees each iteration

A brief comes back after every turn, built so that each attempt starts from what the last ones
learned. It names the iteration, the best score and the target, and the verdict on the last change
with the files it touched. After a kept change it shows what still fails at the new best; after a
rolled-back one, the scorekeeper's failing lines for that attempt. It lists the latest iterations
and, in a long loop, the older ideas that were rolled back, so they are not tried again. An attempt
identical to one already rolled back is rolled back again without running the scorekeeper. After
two iterations without progress it says to step back and try a different approach; when the
last turns gain far less than the best one did, it says tuning is running out and asks for a
structurally different idea. It also
restates the rules. Claude ends each reply with
`<loop-note>what changed and why</loop-note>`. Three more tags:

- `<loop-draft>what is left</loop-draft>` marks a change too big for one turn, such as a new
  algorithm. The loop keeps the files unscored for up to three turns in a row; the next turn is
  scored with the whole draft, which stays only if it beats the best and is rolled back whole
  otherwise. A draft never becomes the best on its own, and protected paths are checked as always.

- `<loop-human>question</loop-human>` pauses the loop for a decision only you should make.
- `<loop-stuck>why</loop-stuck>` says the goal can't be reached as stated, for example when two
  tests contradict each other. The first time, the loop asks Claude to take every point it honestly
  can; said again, it stops with the best version.

A read-only `checker` subagent can review a change before Claude ends its turn. It can run
commands, but every write it tries is refused.

## Development

```
npm test              # the core: node --test
npm run test:mod      # the panel, against the engine: claude plugin test .
npm run validate      # claude plugin validate .
e2e/run.sh slugify    # a real run with a model (default claude-sonnet-5-5)
```

`AGENTS.md` has the layout and the rules for changing it.
