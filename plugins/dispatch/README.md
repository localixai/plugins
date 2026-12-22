<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo.svg">
    <img src="docs/logo-light.svg" width="72" height="72" alt="dispatch">
  </picture>
</p>

<h1 align="center">dispatch</h1>

<p align="center">
  <strong>Send each task to the agent that already did the work</strong>
  <br>
  A Claude Code plugin. Before Claude starts a fresh subagent, it checks whether one from this
  session or an earlier one already worked on it, and wakes that one with its memory.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/tag/localixai/plugins?filter=dispatch-v*&label=version&color=black" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/macOS%20%C2%B7%20Linux-black" alt="macOS and Linux">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#measured">Measured</a> ·
  <a href="https://localix.ai/plugins/docs/dispatch/getting-started">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://localix.ai/plugins/dispatch">localix.ai/plugins/dispatch</a>
</p>

<p align="center">
  <img src="docs/assets/demo.gif" width="860" alt="A real Claude Code session: asked to have a subagent add a per-user limit to the rate limiter, Claude goes to start a fresh one; dispatch holds the call and names the subagent that built the limiter in an earlier session; Claude wakes it with dispatch wake, the woken agent adds the limit in its own style, and the tests pass">
</p>

A subagent that spent an hour on your rate limiter knows the files, the decisions and what you
told it. A fresh one starts from zero and asks you again. dispatch makes Claude check who already
did the work before it starts anyone new.

## Install

```sh
claude plugin install dispatch --marketplace localixai/plugins
```

Restart Claude Code and work as usual. It needs Node.js 20 or newer, on macOS or Linux. The first
time Claude starts a subagent, dispatch reads the last 30 days of transcripts in the background
(seconds); until then calls go through as before.

## How it works

- **A card for every agent.** dispatch keeps a short Markdown card for every session and subagent
  of the last 30 days: its tasks, last report, the files it wrote (with Write or Edit, or from the
  shell) and read, its steps, where and when. Transcripts run to hundreds of megabytes; a card is
  a few kilobytes.
- **A check before every new subagent.** A hook ranks the cards against the brief. When an agent
  of the same kind already did this work (it wrote the files the brief names, or its own tasks
  share the brief's rare words), the call is held once and Claude is told who it is and how to
  wake it. A search, plan or review agent is never held, and neither is a subagent's own call.
- **Waking keeps the original.** A past subagent or session is copied into the current session
  and messaged there with its memory. Its own transcript is never changed. Waking also names the
  files the agent wrote or read that changed or went away after it last worked, so Claude tells it
  to read them again before it acts on what it remembers. When nothing fits, Claude repeats the
  call and a fresh agent starts.
- **A queue when you want one.** `/dispatch:route` puts tasks in a queue by priority, P0 to P3. As
  many go at once as `max_agents` says (2), and a task never goes to a second agent while another
  holds its files. After a compaction or a resume, Claude gets the queue back. Outside the queue
  Claude Code starts as many subagents as it likes, unless you turn on `limit_agents`.

Everything stays on your computer. dispatch reads Claude Code's transcripts, has no model of its
own and makes no network calls.

## Measured

The same follow-up task, once with dispatch and once without, 3 times each (Claude Code 2.1.354,
Haiku 5.5): a subagent had written a command, and a new session asks for two more options of it.

| | The agent that wrote it, woken | A fresh agent | |
| --- | ---: | ---: | ---: |
| Cost | $0.025 | $0.046 | **−45%** |
| Time | 141 s | 323 s | **−56%** |
| The agent's own requests | 11 | 32 | **−67%** |

What was asked worked in all six. This is the case dispatch is for, a follow-up on code an agent knows.
A day later the agent's prompt cache is cold, and the saving is 31%.

| | |
| --- | ---: |
| When the hook holds a call, the agent it names first is the one a person had chosen (15 real sessions, 80 calls held) | 53% |
| What a wrong hold costs | one repeated call |
| The hook before a new subagent, on a month of transcripts (7.3 GB) | 0.22 s |
| The first index of that month | 6 to 7 s |
| Added to every session's context | about 235 tokens |

<sub>Source: [`bench/RESULTS.md`](bench/RESULTS.md), with the commands that measure each row.</sub>

## Use

It works by itself once installed. To steer it:

| | What it does |
| --- | --- |
| `/dispatch:route <task>` | Find the agent that did this work, wake it and hand it the task |
| `/dispatch:queue` | What is at work, what waits and why, what can go now |
| `dispatch find "<task>"` | The shortlist with reasons, in Claude's shell (`!dispatch help` lists every command) |

<details>
<summary><strong>Settings</strong></summary>

In `/config`, or with `claude plugin configure dispatch@localix-lab`.

| Setting | Default | |
| --- | --- | --- |
| `max_agents` | 2 | How many agents the queue hands work to at once |
| `route_agents` | on | Point a new subagent's work at an agent that already did it |
| `limit_agents` | off | Send a new subagent to the queue at `max_agents`, a search or a review aside. `dispatch max <n>` turns it on for one session |
| `track_agents` | on | Record which subagents are at work |
| `restore_queue` | on | Give Claude the queue back after a compaction |
| `days` | 30 | How far back the cards reach |

</details>

## FAQ

<details>
<summary><strong>Does it change my transcripts?</strong></summary>

No. Waking a past agent copies its transcript into the current session's subagents folder, and the
copy is what grows. A test hashes the original before and after, and the live run checks it byte
for byte.

</details>

<details>
<summary><strong>What if it names the wrong agent?</strong></summary>

Claude reads the card and decides. If the card shows other work, it repeats the same call and a
fresh agent starts; an agent is never named for the same call twice.

</details>

<details>
<summary><strong>Waking a big session costs a lot, doesn't it?</strong></summary>

The first message to a woken agent reads its whole context again. The hold names each agent's
context size, the ranking prefers a smaller one at equal relevance, and `dispatch wake` says so
when it is over 150k tokens.

</details>

## Documentation

[localix.ai/plugins/docs/dispatch](https://localix.ai/plugins/docs/dispatch/getting-started) has
[getting started](https://localix.ai/plugins/docs/dispatch/getting-started),
[how it finds the agent](https://localix.ai/plugins/docs/dispatch/how-it-finds) and
[the settings and commands](https://localix.ai/plugins/docs/dispatch/settings).

## Support

dispatch is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix). Questions and bugs:
[open an issue](https://github.com/localixai/plugins/issues/new/choose).

## Contributing

Start with [AGENTS.md](AGENTS.md): the rules (D1 to D7) and the checks.
[CONTRIBUTING.md](CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE).
