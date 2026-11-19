<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo.svg">
    <img src="docs/logo-light.svg" width="72" height="72" alt="localix-loop">
  </picture>
</p>

<h1 align="center">localix-loop</h1>

<p align="center">
  <strong>An agent loop for Claude Code where "done" means proven</strong>
  <br>
  Claude does the work. The loop checks every step itself and keeps only what holds up.
</p>

<p align="center">
  <a href="https://github.com/localixai/localix-loop/actions/workflows/ci.yml"><img src="https://github.com/localixai/localix-loop/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
</p>

<p align="center">
  <a href="#install">Install</a> &bull;
  <a href="https://loop.localix.ai/docs">Docs</a> &bull;
  <a href="https://loop.localix.ai">Website</a> &bull;
  <a href="bench/README.md">Quality bench</a> &bull;
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="docs/assets/how-it-works.png" alt="How localix-loop works: Claude makes a change and ends its turn; a Stop hook with no model in it rejects changes to protected paths, runs the scorekeeper, keeps the change only if the score beats the best so far, and checks hidden tests before it calls the loop done" width="880">
</p>

**"Done" is a claim until something checks it.** An agent that says it is done may be right. Often
you find out later: you try the result, something is off, you explain it, you wait for the fix,
you check the fix broke nothing else. That round trip is the expensive part. localix-loop spends
its effort before the "done" instead: every step is checked against tests Claude can't change.

**① The loop runs the checks, not Claude.** After every change, a hook with no model in it runs
your scorekeeper (a test suite, a build, a benchmark), keeps the change only if the score went up
and rolls back the rest. The loop ends when the score reaches the target, not when Claude says so.

**② The tests aren't the agent's to write or bend.** In a project with no tests, a separate
`examiner` subagent writes them from your goal or spec before any code exists. Claude can't edit
them, and hidden checks it never sees catch code fitted to the visible ones.

**③ What worked keeps working.** Your next goal in the same project, a feature or a bug you found,
extends the tests instead of replacing them, so a new change can't quietly break an old one.

## Install

```bash
claude plugin marketplace add localixai/localix-loop
claude plugin install localix-loop@localix-loop
```

Restart Claude Code, then in a git repository (an empty folder needs only `git init`):

```
/localix-loop:start make the login test suite pass
```

Claude finds a scorekeeper or has the examiner write one, shows you the baseline, and starts once
you agree. When it ends, `git diff` shows the whole change and `REPORT.md` what was checked; you
commit it yourself. It needs Node.js 20 or newer.

## What the bench shows

The [quality bench](bench/README.md) doesn't time runs or count tokens. It builds one project from
an empty folder and changes it five times, the way a person works with an agent. After every round
its own acceptance test, which no approach sees, checks every feature so far, and what fails is
told back to the agent as a person would. Sonnet 5.5, one chain each:

| Approach | Right the first time | Rounds of corrections | Regressions | "Done" that wasn't |
| --- | --- | --- | --- | --- |
| one plain prompt | 6 of 6 | 0 | 0 | 0 |
| Claude Code's `/goal` | 5 of 6 | 1 | 0 | 0 |
| localix-loop | 5 of 6 | 1 | 0 | 1 |
| the `ralph-loop` plugin | 3 of 6 (3 never accepted) | 6 | 0 | 9 |

On this project the model was right on its own: one plain prompt passed every step the first time.
localix-loop matched `/goal`; its one miss was a rule its examiner left untested (an unknown API
path answering 401, not 404), and it said done there. So on a well-specified project of this size the loop adds checking, not correctness, and it
takes far longer. Building the bench found nine defects in localix-loop itself, from hidden checks
that never ran to a judge that waited on a test server; each is fixed and in the
[changelog](CHANGELOG.md). Its row is from the chain before the last three fixes (`8143b4a`).

## Commands

| Command | What it does |
| --- | --- |
| `/localix-loop:start [goal]` | Sets up the goal, the scorekeeper, the protected paths and a budget, then starts |
| `/localix-loop:status` | The goal, the score, iterations kept and rolled back |
| `/localix-loop:stop` | Stops; the working tree keeps the best version |
| `/localix-loop:resume [answer] [--more N]` | Goes on after a pause or a stop |
| `/localix-loop` | Opens the panel |

It never commits: kept versions are git snapshots under `refs/localix-loop/`, so signing and
pre-commit hooks never stop an unattended run.

## Documentation

**[loop.localix.ai/docs](https://loop.localix.ai/docs)** has the rest:
[the definition file](https://loop.localix.ai/docs/definition) and every field,
[how it works](https://loop.localix.ai/docs/how-it-works) (the judge, the guard, hidden checks, the brief, the
subagents, long runs), [the commands](https://loop.localix.ai/docs/commands), [quality](https://loop.localix.ai/docs/quality) and
[the limits](https://loop.localix.ai/docs/limits). To work on localix-loop itself, see [AGENTS.md](AGENTS.md).

## License

MIT
