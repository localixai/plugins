<p align="center">
  <img src=".claude-plugin/icon.png" width="72" height="72" alt="dispatch">
</p>

<h1 align="center">dispatch</h1>

<p align="center">Send each task to the agent that already did the work.</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black.svg" alt="License: MIT"></a>
  <a href="https://plugins.localix.ai/dispatch"><img src="https://img.shields.io/badge/docs-plugins.localix.ai-black" alt="Docs"></a>
</p>

A subagent that spent an hour on your phone layout knows the files, your decisions and your words.
A fresh one starts from zero. With dispatch, Claude checks who already did the work before it
starts anyone new.

```sh
claude plugin marketplace add localixai/plugins
claude plugin install dispatch@localix-lab
```

Restart Claude Code. It needs Node.js 20 or newer, on macOS or Linux.

## How it works

- dispatch keeps a short card for every session and subagent of the last 30 days: its tasks, last
  report, files and steps. Claude starts from a scored shortlist of them and checks it with its own
  Grep and Read.
- Before Claude starts a subagent, a hook checks the cards. If an agent of the same kind already
  did this work, Claude is told who it is and wakes it with its memory. The agent's original
  transcript is never changed. If none fits, Claude repeats the call and a fresh agent starts.
- As many agents work at once as you set in `max_agents` (2 unless you change it). The rest wait
  in a queue by priority, P0 to P3, and a queued task never goes to a second agent while another
  holds its files.
- After a compaction, Claude gets the queue back.

You can also run it by hand: `/dispatch:route <task>` finds and wakes the right agent, and
`/dispatch:queue` shows what is at work and what waits. Claude's shell has a `dispatch` command
too (`!dispatch help` in Claude Code).

## Settings

In `/config`, or with `claude plugin configure dispatch@localix-lab`.

| Setting | Default | |
| --- | --- | --- |
| `max_agents` | 2 | Agents at work at once |
| `route_agents` | on | Point a new subagent's work at an agent that already did it |
| `limit_agents` | on | Send a new subagent to the queue at `max_agents` |
| `track_agents` | on | Record which subagents are at work |
| `restore_queue` | on | Give Claude the queue back after a compaction |
| `days` | 30 | How far back the cards reach |

Everything stays on your computer. dispatch reads Claude Code's transcripts and makes no network
calls.

[Docs](https://plugins.localix.ai/docs/dispatch/getting-started) · [Changelog](CHANGELOG.md) ·
[Contributing](CONTRIBUTING.md) · [Issues](https://github.com/localixai/plugins/issues/new/choose) ·
MIT
