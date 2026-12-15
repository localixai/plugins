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
  <a href="https://plugins.localix.ai/docs/dispatch/getting-started">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://plugins.localix.ai/dispatch">plugins.localix.ai/dispatch</a>
</p>

<p align="center">
  <img src="docs/assets/demo.gif" width="860" alt="A real Claude Code session: asked to have a subagent add a per-user limit to the rate limiter, Claude goes to start a fresh one; dispatch holds the call and names the subagent that built the limiter in an earlier session; Claude wakes it with dispatch wake, the woken agent adds the limit in its own style, and the tests pass">
</p>

A subagent that spent an hour on your rate limiter knows the files, the decisions and what you
told it. A fresh one starts from zero and asks you again. dispatch makes Claude check who already
did the work before it starts anyone new.

## Install

```sh
claude plugin marketplace add localixai/plugins
claude plugin install dispatch@localix-lab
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
- **A queue with a limit.** As many agents work at once as you set in `max_agents` (2 unless you
  change it). The rest wait by priority, P0 to P3, and a queued task never goes to a second agent
  while another holds its files. After a compaction or a resume, Claude gets the queue back.

Everything stays on your computer. dispatch reads Claude Code's transcripts, has no model of its
own and makes no network calls.

## Measured

| | |
| --- | ---: |
| First index of a month of transcripts (1,899 files, 7.3 GB) | 6 to 7 s |
| The hook before a new subagent, on that index | 0.22 s |
| Added to every session's context | about 235 tokens |
| Hand-offs in a real session (28 hours with breaks, 23 subagents) where the shortlist put the agent Claude chose first among the session's own | 61 of 99 (74 in its top two) |
| The whole chain in real sessions on Haiku: held, woken, remembered, queued, closed | 10 of 10 checks |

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
| `max_agents` | 2 | Agents at work at once |
| `route_agents` | on | Point a new subagent's work at an agent that already did it |
| `limit_agents` | on | Send a new subagent to the queue at `max_agents` |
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
fresh agent starts; the same call is never held twice.

</details>

<details>
<summary><strong>Waking a big session costs a lot, doesn't it?</strong></summary>

The first message to a woken agent reads its whole context again. The hold names each agent's
context size, the ranking prefers a smaller one at equal relevance, and `dispatch wake` says so
when it is over 150k tokens.

</details>

## Documentation

[plugins.localix.ai/docs/dispatch](https://plugins.localix.ai/docs/dispatch/getting-started) has
[getting started](https://plugins.localix.ai/docs/dispatch/getting-started),
[how it finds the agent](https://plugins.localix.ai/docs/dispatch/how-it-finds) and
[the settings and commands](https://plugins.localix.ai/docs/dispatch/settings).

## Support

dispatch is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix). Questions and bugs:
[open an issue](https://github.com/localixai/plugins/issues/new/choose).

## Contributing

Start with [AGENTS.md](AGENTS.md): the rules (D1 to D7) and the checks.
[CONTRIBUTING.md](CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE).
