<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="computer-use">
  </picture>
</p>

<h1 align="center">computer-use</h1>

<p align="center">
  <strong>Your agent works the apps of your Mac, and asks you before it sends, pays or deletes</strong>
  <br>
  It reads windows as text, presses and types in them as you would, and gives apps their own commands where they have
  any. What cannot be taken back waits for your yes in a small window that the agent has no way to press.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/tag/localixai/plugins?filter=computer-use-v*&label=version&color=black" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/macOS%2013%20or%20later-black" alt="macOS 13 or later">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#measured">Measured</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="assets/question.jpg" width="860" alt="A Mac with a chat open in Safari and a message typed into it. At the top right a small window asks: Send “I’ll be 10 minutes late” to Anna Smith? Press “Send” in Safari. Its buttons are Don’t and Press">
</p>

## Install

In Claude Code:

```sh
claude plugin install computer-use --marketplace localixai/plugins
```

Restart Claude Code and ask for something in an app:

> Mark "Call the bank" as done in Reminders, and tell me what is still left there.

In Codex, or any other client of the Model Context Protocol, the server is the script `scripts/computer-use` of this
folder. [Setting it up](docs/getting-started.md#other-clients) has the lines for each.

It needs macOS 13 or later and Node 20 or later. Nothing is downloaded. The first time an agent opens an app, macOS asks
you to let **Localix Computer Use** work other apps (Accessibility), and the tool opens that page of System Settings.
The plugin cannot give itself that leave, and does not try.

## What it does

| | |
| --- | --- |
| **Windows** | Opens an app, a file or a page, finds things by their words, presses, fills whole forms, picks dates and options, scrolls, drags, and waits for what it expects to see |
| **Commands** | Reminders, Notes, Calendar, Mail, Finder, Safari, Numbers and other apps that take commands are told what to do directly, in milliseconds and with no window |
| **Your yes** | Your agent stops at a question before it sends, pays, publishes or deletes. The question names what is really pressed, whatever the agent says of it. A delete or a send by an app's own command is refused without one |
| **Your turn** | For a sign-in, a code or a captcha the agent calls you. Once you are in, it goes on by itself |
| **Your place** | While you are in another app, yours stays in front and keeps your keys. What needs the front is left until you are back |

An agent writes one short program for a whole task, so a form is one call and not twenty:

```js
open('Safari'); click('Order form')
fill({ Name: 'Ada Lovelace', Arrival: '2027-01-15', Gift: true, Delivery: 'Express' })
click('Place order', { asks: 'Place the order for 3 pieces?' })
```

## How it works

```mermaid
flowchart LR
  client["Claude Code, Codex, …"] -- "MCP" --> server["the server<br>(Node)"]
  server -- "a socket only you can open" --> helper["Localix Computer Use<br>the tool, and your small window"]
  helper -- "macOS" --> apps["your apps"]
```

The work is done by a small signed app inside the plugin. It holds the leaves macOS gives, so your terminal never gets
them, and it runs the tool itself, so no program can drive it past your questions. Each program that wants to use it is
asked about once, by the name it is signed with. It starts at the first call and ends a few seconds after the last
client has gone.

macOS is the first system. Windows and Linux would be strategies of their own behind the same contract; on them the
server starts and has no tool yet.

## Measured

Ten everyday tasks on a virtual Mac (a message, an order form, eight files renamed, a note, a reminder, a PDF…): one
agent's twelve programs, given to this plugin again, did all ten in 27 seconds of the tool's time with no error. The
tasks and every call: [the run](results/ten-tasks.md).

## Documentation

- [Getting started](docs/getting-started.md): installing it in each client, the leaves macOS asks for, taking them back
- [Programs](docs/programs.md): what an agent can write, and what comes back
- [Questions](docs/questions.md): what waits for you, what is refused outright, and what it does not protect against

A security problem: privately, as [SECURITY.md](SECURITY.md) says.

## Contributing

[AGENTS.md](AGENTS.md) has the layers, the rules and the checks. The repository's
[CONTRIBUTING.md](https://github.com/localixai/plugins/blob/main/CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
