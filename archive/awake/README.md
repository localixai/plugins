<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="awake">
  </picture>
</p>

<h1 align="center">awake</h1>

<p align="center">
  <strong>Your computer stays awake while the agent works</strong>
  <br>
  A Claude Code plugin. Claude Code lets the computer sleep half a minute after it answers, a build still
  running in the background or not. awake holds until that work is done, and your sleep settings return
  15 minutes after the agent goes quiet.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/tag/localixai/plugins?filter=awake-v*&label=version&color=black" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/macOS%20%C2%B7%20Linux-black" alt="macOS and Linux">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#what-it-adds-to-claude-code">Measured</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="assets/waiting-dark.png" width="860" alt="Claude Code after the agent started a command in the background and answered: the status line under the prompt reads awake: waiting: 1 task, beside Claude Code's own 1 shell">
</p>

<p align="center">
  <img src="assets/held-dark.png" width="425" alt="The status line once the command finished and the agent answered: awake: 15m">
  <img src="assets/not-held-dark.png" width="425" alt="The status line when the system refused to keep the computer awake: awake: not held">
</p>

> [!NOTE]
> **Archived.** awake is no longer developed or in the marketplace. The last release is
> [0.4.0](https://github.com/localixai/plugins/releases/tag/awake-v0.4.0).

You start a long task, walk away, and the laptop goes to sleep halfway through the build. I used to
run `caffeinate -dims -t 20000` in a spare terminal before such tasks and then forget to stop it.
awake starts and stops the hold itself, going by what the agent does.

## Install

Download `awake-0.4.0.zip` from that release and run `claude --plugin-dir awake-0.4.0.zip`. It runs on macOS and Linux and needs `node` 20 or later on the `PATH` the agent's
hooks see. On Linux it holds through `systemd-inhibit`, which works from a desktop session.

The same folder is also an [Agent Plugins](https://agent-plugins.org) package (`plugin.json` and
`hooks.json` at its top), so a client of the core loads it as it is.

## What it adds to Claude Code

On a Mac, Claude Code holds the computer awake while it works on a turn. If that is all you need, you
don't need this plugin. What it leaves out, measured on macOS with Claude Code 2.1.354 on 22 December
2026:

| What runs | Claude Code alone | With awake |
| --- | --- | --- |
| A turn in the terminal | held | held |
| A command in the background, after the answer | let go 30 seconds after the answer, the command still running | held until it ends, then 15 minutes |
| `claude -p` | never held | held |

## How it works

- **Work holds the computer.** Every prompt, tool call, tool result, subagent, compaction and answer
  counts. The hold ends 15 minutes after the last one, and the system's own sleep settings apply again.
- **Background work counts too.** In Claude Code a build started with `run_in_background`, a background
  subagent or a monitor holds it until it ends. Waiting for you, on a question or a permission, does not.
- **One hold for every agent.** Ten sessions in three clients start one small process, which holds the
  computer with `caffeinate` on macOS and `systemd-inhibit` on Linux. No tool call waits for it.
- **Only the computer stays awake.** The display sleeps and locks as your system is set, unless you turn
  on "Keep the display on too".
- **It says when it can't.** The status line shows `awake: 14m`, `awake: waiting: 1 task` or
  `awake: not held`. `awake status` in a shell says why.

The minutes and the display are in `/config`; the rest are [environment variables](docs/settings.md#variables).

A closed lid on battery puts a Mac to sleep whatever holds it, and Windows is not supported yet. The
other cases are in [Limits](docs/limits.md).

## Documentation

| Page | What it covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | What counts as work, and how to see whether it holds now |
| [Settings](docs/settings.md) | The two options in `/config`, the variables, and how the hold is made |
| [Limits](docs/limits.md) | Where the hold can end early, or last longer than you expect |

## Support

awake is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

Questions and bugs: [open an issue](https://github.com/localixai/plugins/issues/new/choose).
A security problem: privately, as [SECURITY.md](SECURITY.md) says.

## Contributing

[AGENTS.md](AGENTS.md) has how it works, the layout, the rules and the checks. The repository's
[CONTRIBUTING.md](https://github.com/localixai/plugins/blob/main/CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
