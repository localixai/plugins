<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo.svg">
    <img src="docs/logo-light.svg" width="72" height="72" alt="localix-loop">
  </picture>
</p>

<h1 align="center">localix-loop</h1>

<p align="center">
  <strong>An agent loop for Claude Code where "done" means proven</strong>
</p>

<p align="center">
  Claude does the work. The loop checks every step itself, with tests Claude can't edit and checks
  it never sees, and keeps only what holds up.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#use">Use</a> ·
  <a href="#what-done-means-here">What "done" means</a> ·
  <a href="bench/README.md">Quality bench</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="docs/assets/how-it-works.png" alt="How localix-loop works: Claude makes a change and ends its turn; a Stop hook with no model in it rejects changes to protected paths, runs the scorekeeper, keeps the change only if the score beats the best so far, and checks hidden tests before it calls the loop done" width="880">
</p>

You give it a goal. The loop gets a scorekeeper for it, a command that measures the goal, such as a
test suite; when there is none, a separate agent writes one before any code exists. Claude works
toward the goal, and after every change the loop, not Claude, runs the scorekeeper. It ends when the
score reaches the target, not when Claude says it is done.

## Why: the price of "done" is what comes after it

An agent that ends its turn with "done" has made a claim. Whether it holds, you find out later: you
try the app, something is off, you explain it, you wait for the fix, you check that the fix did not
break something else. That round trip is the expensive part of working with an agent, paid in your
time, and it is paid again for every defect that slipped through and for every regression a later
change brings in.

localix-loop spends its effort before the "done" instead. A run takes longer and uses more tokens
than one prompt, because every step is measured and every claim is checked. What you get back is a
"done" you can rely on: proven by checks the agent could not weaken, on inputs it never saw, with
nothing that worked before broken on the way. The comparison that matters is not one run against
another, but the whole way to a result you accept: the run, plus every round of corrections after
it.

## What "done" means here

- **The loop runs the scorekeeper.** Claude's claims don't move the score; the command's output
  does. "Done" is the score reaching the target, decided by a hook with no model in it.
- **The exam is not written by the student.** In a project with no tests, the `examiner` subagent
  writes them from the goal or the spec, before any code exists, and shows that they fail first. The
  agent that writes the code never writes its own tests.
- **The scorekeeper can't be changed.** Edits to protected paths (the tests, the score script) are
  refused as they are made. If one gets through anyway, it is rolled back unscored.
- **Hidden checks.** Checks Claude never sees run on every version that beats the best. A version
  that passes fewer of them than the best did is rolled back as overfitting, and the loop finishes
  only when they all pass, so fitting the visible tests gains nothing.
- **The score only goes up.** A change that doesn't beat the best version is rolled back, so a
  regression never stays.
- **What worked keeps working.** A later goal in the same project extends the scorekeeper instead
  of replacing it: the earlier tests stay and keep guarding what they guarded, so a new feature
  cannot quietly break an old one.
- **"Can't be done" is said, not hidden.** When the goal can't be reached as stated (two tests that
  contradict each other), the loop stops with the best version and says why, rather than calling it
  done.
- **A report you can read instead of re-checking.** `REPORT.md` says what was run, what passed, what
  was kept and what was rolled back.
- **No commits.** Kept versions are git tree snapshots under `refs/localix-loop/`, so signing and
  pre-commit hooks never stop an unattended run. You review the final diff and commit it yourself.

## Measured: quality, not minutes

The [quality bench](bench/README.md) builds one project from an empty folder and then changes it
five times, the way a person works with an agent, once with each approach: localix-loop, the
`ralph-loop` plugin, Claude Code's `/goal`, and one plain prompt. After every round the bench runs
its own acceptance test, which no approach sees, and tells the agent what failed as a person would.
It counts what reaches the person: steps that were not right the first time, the rounds of
corrections they took, what broke that had worked before, and every "done" that was not.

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

**Next goals in the same project.** Start the next loop the same way, with what you want next: a
feature, a change to the spec, or a bug you found ("export breaks on titles with commas"). The
examiner extends the project's scorekeeper rather than writing a new one: it adds cases for the new
goal, for a bug first a case that shows it failing, and changes an old case only where the new goal
changes that behaviour on purpose, naming each one. The loop then starts with the new cases failing
and the old ones passing, and keeps them passing.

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
node bench/src/chain.mjs --approaches localix-loop --label dev   # the quality bench, bench/README.md
```

`AGENTS.md` has the layout and the rules for changing it.
