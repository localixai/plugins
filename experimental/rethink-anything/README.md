<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="rethink-anything">
  </picture>
</p>

<h1 align="center">rethink-anything</h1>

<p align="center">
  <strong>A better algorithm for anything you can run, with proof</strong>
  <br>
  A Claude Code plugin for algorithmic analysis. Your agent finds what limits a system and what others have tried, redesigns it on
  every level from the algorithm to the hardware, and keeps only what a judge with no model in it proves
  better.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/tag/localixai/plugins?filter=rethink-anything-v*&label=version&color=black" alt="Version"></a>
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
  <img src="assets/demo.gif" width="860" alt="An agent is asked to make collisions many times faster. A judge turns down three of its five ideas and keeps two; the one that compares only neighbours asks 35 balls instead of 260. The result is 31.1 times as fast with the same contacts">
</p>

> [!NOTE]
> **Experimental.** The judge is tested; an agent's own ideas have been measured in [three runs](#an-agent-on-its-own), too few to promise you anything.

## Install

```sh
claude plugin install rethink-anything --marketplace localixai/plugins
```

Restart Claude Code, then in a git repository:

```
/rethink-anything:study why does the search take so long, and would Rust help?
```

In Codex: `codex plugin marketplace add localixai/plugins`, then `codex plugin add rethink-anything@localix-lab`. Type `$` and the
skill's name where a command here has `/`, and trust the plugin's hook with `/hooks`.

Or ask what exists first: `/rethink-anything:look a faster way to count lines` ([GitHub command](https://cli.github.com) needed).

A study measures, changes nothing, and answers with what limits the system, how much room there is, and a few
proposals with the arithmetic behind each. To have them built and judged:

```
/rethink-anything:start search answers in a tenth of the time
```

It needs Node.js 20 or newer and git, on macOS or Linux.

## What it looks at

| System | For example |
| --- | --- |
| **Models** | Several tokens guessed and checked in one pass, fewer bits where they do no harm, layers skipped once an answer is settled, experts fetched before they are asked for |
| **Engines** | Who can meet whom, what is seen at all, frames that adapt to the time that is left |
| **Codecs** | What this data is that a general tool cannot know. Also methods that do not exist yet |
| **Compilers** | Fewer walks over the tree, code generated while the program runs |
| **Backends** | The query, the trips, the batch, and whether a part of a Node service belongs in Rust |
| **Kernels** | Bytes against arithmetic, shapes, what this very chip is good at |

Each field has [notes](skills/study/fields/) on what limits it, what to try and how to judge the result. Any
other system goes by the same method: whatever a command can run, and whose answer can be checked.

## How it works

**A study comes first.** What is computed, what each part costs, how the cost grows, and the floor: the least
any method has to do on this machine. The room between the two says whether a redesign is worth it.

**The best known solution is the bar.** The agent writes down its own design first, then looks at what others built, what holds
them back, and what was tried and given up. A failure by law still stands. A failure by circumstance, such as missing hardware or a weak
model, may be an opening. The report opens with where the result stands: when it is below the best known one, you are told to take that.

**Then every level is asked**, from the top down: the question itself, the algorithm, the data, the system
and its languages, what happens while it runs, the hardware, the constants.

**A judge decides about each version.** It is a script, and the agent cannot argue with it:

- The system as it was is frozen, and its answers are the right ones. Where many answers are right, a check
  of yours decides.
- Two versions run by turns, each from its own clean build. Where an input can be made, every round has one of its
  own, and no run finds anything that the last one left.
- A version is kept when the whole range of its likely gain is above zero, at 99.5%.
- Limits hold: a gain in speed cannot be paid for with memory, or with a model's quality.
- An input that broke a version is asked of every later one.

**Better can also mean less**: memory, size, or any number your program prints, with the answers held the same.

**A new design gets time to grow.** It starts out worse than one that was tuned for years. So it has a line of
its own, built by a subagent in its own worktree, and leads only once it is proven better.

**At the end** the best version meets the original on new inputs, and beside it the best known tools, if you
named any. It stays in your working tree, uncommitted.

**You see it.** Your agent makes a page of the result: what became better, and a moving drawing of how the new design
works. It composes each page anew from ready components; the figures in it are the judge's.

<p align="center">
  <img src="assets/page.png" width="860" alt="A page made for the collisions example: on the left one ball asks all 260 others whether they touch, on the right only the 35 in the nine cells of a grid around it">
</p>

## Measured

<p align="center">
  <img src="assets/levels.png" width="860" alt="Five systems and the levels that made them better: a small language model 85 times by its algorithm, data and hardware; a search service in Node 65 times by moving a part to Rust, a better algorithm and threads; an interpreter 35 times by generating code while it runs; collisions in a game 31 times by the algorithm; a compressor 4.8 times by the algorithm">
</p>

Five small systems of ours, each written the plain way, with a list of edits made in advance and some of
them bad on purpose. This measures the judge. It does not say how good an agent's ideas will be on your code.

| System | Before | After | Overall | Turned down |
| --- | ---: | ---: | ---: | --- |
| [A language model](examples/model/REPORT.md) with made-up weights writes 32 tokens | 352 ms | 1.33 ms | **84.8×** | leaving early, 4-bit weights, a thread for every product |
| [A search service in Node](examples/backend/REPORT.md), 30 requests | 627 ms | 9.47 ms | **65.0×** | nothing |
| [An interpreter](examples/compiler/REPORT.md), one of three programs | 94.6 ms | 2.17 ms | **35.2×** | generated code that lost the low bits of a product |
| [Collisions](examples/engine/REPORT.md) of 8,000 balls, 40 frames | 671 ms | 10 ms | **31.1×** | a frame that skipped its work, a keyword, wider cells |
| [A compressor](examples/codec/REPORT.md), a server's log | 91,890 bytes | 18,580 bytes | **4.81×** | a file hidden on the disk, a model that took 341 MB |

<sub>Source: the linked reports. `examples/replay backend` runs one again on your machine. Overall is the mean over all scenarios of a system.
All figures here are examples that show what the plugin can do; yours will differ.</sub>

In the Node service a plain rewrite in Rust gave about 9 times, and a better algorithm in the same JavaScript
about 18. The compressor beats bzip2, the best of its five rivals, by 1.3 times in size; it takes 8 times as long
and 41 times the memory, and its method has been known for decades.

These systems had never been tuned. In code that experts have worked on, expect percents, or a new design.

### The search

`gh search repos "three words"`, the way agents usually search, looks for that exact phrase. In six weeks of the author's sessions 46% of
the repository searches came back empty; asked again as words, 22 of 26 of them found something. Whether the first ten results hold
the project that answers the question:

| Questions | `gh search repos "…"` | `scout find` |
| --- | ---: | ---: |
| 15 from those sessions, which the tool was tuned on | 1 | 10 |
| 12 written down before it ever ran on them | 0 | 7 |

<sub>Source: [`replay.json`](bench/results/replay.json) and [`sessions.json`](bench/results/sessions.json); `node bench/replay.mjs` runs the
table again.</sub>

### An agent on its own

In [two live sessions](bench/trials/2026-12-27-live-sessions.md) with Sonnet 5.6 the agent made the Node service above 40.4 times as fast in six tries, and a
log reader of ours 1.98 times as fast in eight: one with much room, one where the limit was the parser.

[One run](bench/trials/2026-12-27-count-lines.md), with an earlier form of these skills: asked for a better `sort | uniq -c | sort -rn`, a fresh
agent built in 27 minutes one that is 12 to 36 times faster than that pipeline and 1.6 to 3.9 times faster than ClickHouse, the best it found. It
was still told "below": on two inputs of seven it takes more memory than ClickHouse.

## Commands

| Command | What it does |
| --- | --- |
| `/rethink-anything:look [what]` | What exists, what was tried, how it ended and why. Claude may also use it by itself |
| `/rethink-anything:study [what]` | What limits it, the room there is, ranked proposals. Claude may also use it by itself when you ask such a question |
| `/rethink-anything:start [goal]` | Studies, agrees with you on what counts as better and right, then builds and judges versions |
| `/rethink-anything:status` | How much better so far, the lines of design, what was learned |
| `/rethink-anything:stop` | Ends it with the last race and the report |
| `/rethink-anything:show` | The result of the last search as a page, opened in the browser |

## FAQ

<details>
<summary><strong>Can it invent a new algorithm?</strong></summary>

It can search for one. The original is then the simplest method that works, the answer is checked by a property
(the file unpacks to itself, the route is valid), and the best known tools run beside it as rivals. The judge
proves "better than these, on these inputs". Whether a method is new is a question for the literature: a
subagent looks there before anything is called new.

</details>

<details>
<summary><strong>Will it bring another language into my project?</strong></summary>

Only when you agree. It weighs that like any other move: the share of the work, the crossings, a second
toolchain. Often the better algorithm in your present language gives more.

</details>

<details>
<summary><strong>What can still go wrong?</strong></summary>

The judge checks what the scenarios show. A mistake on an input none of them makes goes unseen: the `skeptic`
subagent looks for those before the end, and your own tests still have to pass. A gain smaller than the
machine's noise stays unproven even when it is real. And it is no sandbox: it runs the commands in
`.rethink.json` with your rights.

</details>

<details>
<summary><strong>How is it different from localix-loop?</strong></summary>

[localix-loop](https://github.com/localixai/plugins/tree/main/experimental/localix-loop) works until your tests pass. rethink-anything starts from a system that is right
already and looks for a better design of it.

</details>

## Documentation

| Page | What it covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | A first study, a first search, and what you have when it ends |
| [The definition file](docs/definition.md) | Every field of `.rethink.json` |
| [How the judge works](docs/how-it-judges.md) | What it does with a version, what it stops, what it cannot see |
| [Setting up a measurement](skills/start/measuring.md) | A recipe for each kind of system, and the mistakes that make a judge lie |
| [Notes by field](skills/study/fields/) | What limits it, what to try, how to judge it |

The same pages, with a search: [localix.ai/plugins/docs](https://localix.ai/plugins/docs/rethink-anything).

## Support

rethink-anything is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

Questions and bugs: [open an issue](https://github.com/localixai/plugins/issues/new/choose).
A security problem: privately, as [SECURITY.md](SECURITY.md) says.

## Contributing

[AGENTS.md](AGENTS.md) has the words, the layout, the rules (R1 to R16) and the checks. The repository's
[CONTRIBUTING.md](https://github.com/localixai/plugins/blob/main/CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
