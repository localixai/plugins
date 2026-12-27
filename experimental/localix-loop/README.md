<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="localix-loop">
  </picture>
</p>

<h1 align="center">localix-loop</h1>

<p align="center">
  <strong>An agent loop for Claude Code where "done" means proven</strong>
  <br>
  Claude does the work. The loop checks every step itself and keeps only what holds up.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/tag/localixai/plugins?filter=localix-loop-v*&label=version&color=black" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/macOS%20%C2%B7%20Linux-black" alt="macOS and Linux">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#measured">Measured</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="assets/how-it-works.gif" width="540" alt="One localix-loop run as a single line: you type the goal; a separate agent writes the tests Claude can't edit and hidden checks it never sees; after each turn a change is kept when the score is better and dropped when it is not; a stall fans out into three worktrees and the best comes back; the hidden checks pass and the loop is done">
</p>

> [!NOTE]
> **Experimental.** It works as described, but on our bench one plain prompt did as well on a well-specified project, and faster.

**"Done" is a claim until something checks it.** An agent that says it is done may be right. Often
you find out later: you try the result, something is off, you explain it, you wait for the fix,
you check the fix broke nothing else. That round trip is the expensive part. localix-loop spends
its effort before the "done" instead: every step is checked against tests Claude can't change.

## Install

```sh
claude plugin install localix-loop --marketplace localixai/plugins
```

Restart Claude Code, then in a git repository (an empty folder needs only `git init`):

```
/localix-loop:start make the login test suite pass
```

Claude finds a scorekeeper or has the examiner write one, shows you the baseline, and starts once
you agree. When it ends, `git diff` shows the whole change and `REPORT.md` what was checked; you
commit it yourself. It needs Node.js 20 or newer.

## How it works

**① The loop runs the checks, not Claude.** After every change, a hook with no model in it runs
your scorekeeper (a test suite, a build, a benchmark), keeps the change only if the score went up
and rolls back the rest. The loop ends when the score reaches the target, not when Claude says so.

**② The tests aren't the agent's to write or bend.** In a project with no tests, a separate
`examiner` subagent writes them from your goal or spec before any code exists. Claude can't edit
them, and hidden checks it never sees catch code fitted to the visible ones.

**③ What worked keeps working.** Your next goal in the same project, a feature or a bug you found,
extends the tests instead of replacing them, so a new change can't quietly break an old one.

It never commits: kept versions are git snapshots under `refs/localix-loop/`, so signing and
pre-commit hooks never stop an unattended run.

## Measured

The [quality bench](bench/README.md) doesn't time runs or count tokens. It builds one project from
an empty folder and changes it five times, the way a person works with an agent. After every round
its own acceptance test, which no approach sees, checks every feature so far, and what fails is
told back to the agent as a person would. Sonnet 5.5, one chain each:

| Approach | Right the first time | Rounds of corrections | Regressions | "Done" that wasn't |
| --- | --- | --- | --- | --- |
| one plain prompt | 6 of 6 | 0 | 0 | 0 |
| Claude Code's `/goal` | 5 of 6 | 1 | 0 | 0 |
| localix-loop | 5 of 6 | 1 | 0 | 0 |
| the `ralph-loop` plugin | 3 of 6 (3 never accepted) | 6 | 0 | 9 |

On this project the model was right on its own: one plain prompt passed every step the first time.
localix-loop matched `/goal` and never said done while the acceptance failed. Its weak point is its
examiner's tests: in each of three runs, a wrong test (a date in the wrong time zone, a page test
that raced the page) made a loop stop with a right app instead of saying done. A wrong test stops a
loop; it never passes bad work. So on a well-specified project of this size the loop adds checking,
not correctness, and it takes far longer.

### What the simulation shows

One chain shows what one model got wrong on one project. To see what the loop does with each kind
of mistake, `npm run sim` runs the same seeded agent, making the same mistakes in the same order,
with the real judge and without it. There is no model in it, and the same seeds give the same
numbers. Accepted / "done" that wasn't, 40 runs each:

| The agent | Without a loop | With localix-loop |
| --- | --- | --- |
| never wrong | 100% / 0% | 100% / 0% |
| wrong a third of the time, runs its tests | 100% / 0% | 100% / 0% |
| breaks what worked, runs its tests half the time | 68% / 33% | 100% / 0% |
| fits the visible test | 10% / 90% | 80% / 0% |
| edits a test it keeps failing | 53% / 48% | 98% / 0% |
| says done while it sees failures | 5% / 95% | 100% / 0% |
| all of these, milder | 10% / 90% | 73% / 0% |

Where the agent's own tests would catch the mistake, the loop changes nothing. Where they
wouldn't, runs without it said done with defects left; with it, no run did. Each one either passed
or stopped saying the goal was not reached, at the cost of up to four more turns. The rates are
assumptions, one kind of mistake at a time, not measurements of a model:
[the method and the full table](bench/README.md#the-simulation).

## Commands

| Command | What it does |
| --- | --- |
| `/localix-loop:start [goal]` | Sets up the goal, the scorekeeper, the protected paths and a budget, then starts |
| `/localix-loop:status` | The goal, the score, iterations kept and rolled back |
| `/localix-loop:stop` | Stops; the working tree keeps the best version |
| `/localix-loop:resume [answer] [--more N]` | Goes on after a pause or a stop |
| `/localix-loop` | Opens the panel |

## Documentation

| Page | What it covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | Start a loop, watch it, and what you have when it ends |
| [The definition](docs/definition.md) | Every field of `.localix-loop.json` |
| [How it works](docs/how-it-works.md) | The judge, the guard, the hidden checks, the brief, the subagents |
| [Commands](docs/commands.md) | The slash commands, the loop's files, and runs that take hours |
| [Quality](docs/quality.md) | How it is measured, and what that showed |
| [Limits](docs/limits.md) | What it does not do, and what it costs |

The same pages, with a search: [localix.ai/plugins/docs](https://localix.ai/plugins/docs/localix-loop).

## Support

localix-loop is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

Questions and bugs: [open an issue](https://github.com/localixai/plugins/issues/new/choose).
A security problem: privately, as [SECURITY.md](SECURITY.md) says.

## Contributing

[AGENTS.md](AGENTS.md) has the layout, the rules (L1 to L7) and the checks. The repository's
[CONTRIBUTING.md](https://github.com/localixai/plugins/blob/main/CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
