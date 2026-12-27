<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="tokendoctor">
  </picture>
</p>

<h1 align="center">tokendoctor</h1>

<p align="center">
  <strong>See where your Claude Code tokens go</strong>
  <br>
  Replays your own past sessions to show what each change would have saved, then changes only what you pick.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/tag/localixai/plugins?filter=tokendoctor-v*&label=version&color=black" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/macOS%20%C2%B7%20Linux-black" alt="macOS and Linux">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#what-the-slide-costs-and-saves">Measured</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="assets/demo.gif" width="860" alt="tokendoctor in a real Claude Code session: /tokendoctor:sessions, then the daily trend">
</p>

What a setting saves depends on how you work: how long your sessions run, which models you use, what
the work is. A number from someone else's sessions, mine included, says little about yours. So
tokendoctor starts by looking back at your own.

## Install

```sh
claude plugin install tokendoctor --marketplace localixai/plugins
```

Restart Claude Code and run `/tokendoctor:sessions` to see what your last 30 days would have cost
at each window. Nothing changes until you pick it.

## What it does

**① Look back at your last 30 days.** `/tokendoctor:sessions` replays every session you had,
request by request, at compaction windows of 200K, 300K, 400K and 600K, and shows what each would
have cost. It only reads your transcripts, makes no model calls and changes nothing. The figure is
an upper bound: a replay can't see work the model would have redone after a summary.

**② Change only what your sessions show pays, and undo it.** `/tokendoctor:optimize` proposes
changes from those numbers and checks your settings against Claude Code's docs; it applies only the
ones you pick, each shown as a diff first. `/tokendoctor undo` puts any of them back.

**③ Optional: slide instead of summarize.** When Claude Code would stop to summarize the
conversation, tokendoctor drops old tool output instead and keeps every message. There is no model
call, so it takes milliseconds, not a minute.

**④ Optional: keep the cache warm through a break.** Come back after the prompt cache's hour and
the next message writes the whole conversation into it again, at twice the input price. With
`/tokendoctor keepalive on`, a one-word fork of the conversation reads it from the cache six minutes
before the hour runs out, which starts the hour again ([more below](#keep-the-cache-warm-through-a-break)).

## What there is to find today

This page used to open with "up to 38% less". That was the cost per request in my own sessions after
two changes in October: a 400K compaction window and Sonnet for subagents. Claude Code compacted only
near 967K tokens then, and two thirds of my main-thread cost went to requests with more than 400K in
context.

Since version 2.1.334 Claude Code compacts near 400K by itself on most models with a 1M window. You
have that saving without a plugin, so the number is gone from the headline. What tokendoctor looks
for now is the rest:

- **A window that stands over the new default.** `/autocompact 1M` saves one for the model you are
  on, and "Keep" in Claude Code's one-time question saves 1M for every model you had not set. An old
  `autoCompactWindow` holds them all.
- **Subagents on the top model.** In my last 30 days they made 39% of all cost.
- **Delegation that did not save the reading.** After 214 of my 723 subagent runs that read files,
  the main conversation read the same files again.
- **Settings that do nothing or are on their way out**, checked against Claude Code's docs as they
  are today, and instructions written for older models.

The replay says what a window smaller than the default could still save you. Over my last 30 days
that is up to 11.4% at 300K and up to 15.5% at 200K, for 528 and 1,164 more compactions, each a pause
of about a minute. Less of it is real, because after a summary Claude reads some files again. On the
benchmark's day of work the replay promised 74% and live runs at that window saved 49%. On its week
of work it promised 27% and they saved 8%.

## What the slide costs and saves

Measured on Claude Code 2.1.354, 22 December 2026, Haiku 5.5, a 100K window so that it compacts several
times. In the first two tasks of the [benchmark](bench/README.md) Claude Code builds a TypeScript project
against tests it can't change, so a run counts only if the tests pass. Every run passed.

| Slide against a summary | Cost | Time |
| --- | --- | --- |
| A day of coding work, 2 runs each | −40% | −29% |
| Four libraries from their stubs in one go, 2 runs each | −39% | −39% |
| Reading 40 files one after another, 3 runs each of two tasks | +12% and +15% | −6% and −15% |

In the two coding tasks Claude read 1 to 10 files again after its summaries and none after the
slides. Where the work is only reading, the slide costs more: it leaves more in context than a summary
does. It keeps every word that was said, and a fact that stood only in a tool's output goes with that
output unless Claude had written it down. In my own sessions on Opus 5.5 a slide left 165K tokens and
a summary 112K, and a summary on Opus 5.6 paused the work for 54 seconds (the median of 35). Every
run, the losing ones too, is in [bench/HISTORY.md](bench/HISTORY.md).

<p align="center">
  <img src="assets/dashboard.png" alt="The author's tokendoctor dashboard: 57% of the spend was Claude re-reading the conversation" width="860"><br>
  <sub><code>/tokendoctor:dashboard</code>: where every token went, by day, model, subagent and project. One local file; this one is mine.</sub>
</p>

## Keep the cache warm through a break

On a plan, Claude Code keeps the main conversation in the prompt cache for an hour. Come back
later than that and the next message writes the whole conversation into the cache again, at twice
the input price. With `/tokendoctor keepalive on`, six minutes before the hour runs out tokendoctor
sends a one-word fork of the conversation. The fork reads the conversation from the cache, which
starts the hour again, and adds nothing to yours.

One live session on Sonnet 5.5, 26 November 2026, with a ping at minute 54 and nothing else in
between:

| Minute | Request | Read from cache | Written |
| --- | --- | --- | --- |
| 0 | yours | 21,877 | 0 |
| 54 | the ping | 21,880 | 0 |
| 70 | yours | 21,880 | 11 |

It pings only conversations of 200K tokens or more, and only when it knows the cache is warm. A
break starts with 4 pings, and the number moves between 2 and 6 as it learns from your breaks: at
most 3 an hour and 30 a day on the machine, none past 80% of a plan limit.

It is off by default because it rarely pays much. Over my last 30 days (41 sessions), 9 of 23
breaks longer than 54 minutes would have come back to a warm cache: $26.21 of rewrites saved for
$5.51 of pings, 1.6% of the month. In 12 the pings ran out before I came back, and in 2 I was back
within the hour anyway. `/tokendoctor:sessions` runs the same replay over your own breaks. The
rest is in [its page of the docs](docs/keepalive.md).

## Commands

| Command | What it does |
| --- | --- |
| `/tokendoctor:sessions [days]` | Replays your past sessions (30 days, or `days`) at smaller windows: what each would have saved, then where your tokens went. Reads only. |
| `/tokendoctor:audit` | Your settings, memory, CLAUDE.md and subagent prompts checked against the docs and for instructions written for older models, by severity. Reads only. |
| `/tokendoctor:dashboard [days]` | Opens a local dashboard of every session on this machine. |
| `/tokendoctor:optimize [focus]` | Proposes up to five changes from your numbers and applies the ones you pick. |
| `/tokendoctor [name] [value]` | Shows, explains or changes a setting, with no model call. |
| `/tokendoctor undo [n]` | Lists every change tokendoctor made and puts one back. |

Nothing leaves your machine. tokendoctor itself fetches two public pages of Claude Code's docs, once
a day; with keepalive on, its pings go to the model through Claude Code like any message of yours.
It never switches your models on its own.

## Documentation

| Page | What it covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | Install it, and see your own number before anything changes |
| [Your sessions](docs/sessions.md) | The replay, the report, the dashboard and the daily trend |
| [The audit](docs/audit.md) | All 51 checks, and which page of Claude Code's docs each rests on |
| [Settings](docs/settings.md) | What `/tokendoctor` shows, explains and changes |
| [The slide](docs/slide.md) | How it works, on Team and Enterprise logins too |
| [Keep the cache warm](docs/keepalive.md) | When it pings, when it does not, and what it costs |
| [Undo](docs/undo.md) | Every change it made, and the way back |
| [Commands](docs/commands.md) | Every command, and the programs behind them for a shell |
| [The numbers](docs/proof.md) | Six weeks of real use, and the slide on the benchmark |
| [Limits](docs/limits.md) | What it reads, what goes over the network, what it cannot see |

The same pages, with a search: [localix.ai/plugins/docs](https://localix.ai/plugins/docs/tokendoctor).

## Support

tokendoctor is free and made by a small lab without investors. If it saves you tokens, you can
[buy us a coffee](https://buymeacoffee.com/localix).

Questions and bugs: [open an issue](https://github.com/localixai/plugins/issues/new/choose).
A security problem: privately, as [SECURITY.md](SECURITY.md) says.

## Contributing

[AGENTS.md](AGENTS.md) has the layout, the rules (T1 to T15) and the checks. The repository's
[CONTRIBUTING.md](https://github.com/localixai/plugins/blob/main/CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
