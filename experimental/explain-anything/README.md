<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="explain-anything">
  </picture>
</p>

<h1 align="center">explain-anything</h1>

<p align="center">
  <strong>Show how something works, instead of writing about it</strong>
  <br>
  A Claude Code plugin. Your agent writes a short story, and a fixed engine draws it as a machine you can play, open and turn:
  for a desktop and a phone, dark and light, with films for posts.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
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
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="assets/desktop-light.gif">
    <img src="assets/desktop.gif" width="1000" alt="A page on a desktop. A change is pushed into a pipeline drawn as a machine with labels round it. The tests do not match, so the gate stays shut and the change goes back. The fix passes, the gate opens, and the app has the new version">
  </picture>
</p>

> [!NOTE]
> **Experimental.** The engine is tested; how well a page explains is up to the story your agent writes. Read it before you post it.

## Install

```sh
claude plugin install explain-anything --marketplace localixai/plugins
```

Restart Claude Code, then ask:

```
/explain-anything:explain how a hash table finds a value, for people learning to program
```

You get one HTML file that works without a network, and a picture of it on every screen. It needs Node.js 20 or newer and
Chrome or Edge; films need ffmpeg.

### The same page on a phone

Numbers take the place of the labels, the words follow under the drawing, and the camera goes to where each step happens.
A reader picks dark or light; until then the page follows their system.

<p align="center">
  <img src="assets/phones.gif" width="720" alt="The same page on two phones, dark and light, playing the same steps: the camera moves from the terminal to the tests, the gate and the app">
</p>

## How it works

Your agent never places anything. It writes what there is and what happens:

```
plan                                  the floor from above, the back row first
  .   .    table table
  .   hash .     .
  cat .    dog   .

things
  cat: cube "cat" | A key. The name you ask for.
  table: row 6 numbered | The table. Every place has a number, so any one opens at once.

step Store | The number is the place. The key goes there with its value.
  put "cat: 9" in table 2
```

The engine does the rest, the same way every time:

- **Places and motion.** The floor plan becomes a scene, each verb becomes motion, and each step lasts as long as its sentence takes to read.
- **Labels that touch nothing.** It looks for the largest drawing at which every label has a free place and no two lines cross.
- **Two layouts.** A desktop has labels round the drawing. A phone has numbers in it, a list under it, and a camera that goes to where the step happens.
- **Two themes.** Dark and light have their own materials. A page follows the reader's system until they choose.
- **A look at itself.** Every build is opened on four desktops and two phones, at every step. What overlaps, leaves the page or hides is named.
- **Honest figures.** A figure with a unit has to stand in a source you quote, or nothing is built. Every page says what its drawing simplifies.

A film for a post is one more command: a square, 9:16 or 16:10, as an mp4 and a gif.

## Measured

On an Apple M5, on 28 December 2026.

| | |
| --- | --- |
| What an agent reads | One page of instructions, 9 KB |
| What it writes | A story of 1.4 to 2.1 KB in our five examples |
| A build with its look on six screens | About 5 seconds for all five at once |
| A page | 124 to 178 KB, fonts included; a frame is drawn in 0.7 to 1.3 ms |

Six agents that had seen only the instructions made a page each, two at a time, and we mended what each pair ran into. They
took 24 to 45 seconds each. The first two pages explained little, the next two met a crash, and the last two had no build that
failed; one of those is [the story about retries](examples/retries.story). Six are too few to promise you the same, and their own
reviews still found weak spots: something that waits is hard to show, and a step's still picture shows its end, not what
travels in it.

## Documentation

| Page | What it covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | A first page, what is on it, and a film of it |
| [The story file](docs/story.md) | The whole format, for changing a page by hand |
| [Kinds and verbs](skills/explain/SKILL.md) | Everything a story can hold and do |
| [Examples](examples/) | Five stories: a release, retries, a hash table, two searches, a long chat's cost |

## Support

explain-anything is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

Questions and bugs: [open an issue](https://github.com/localixai/plugins/issues/new/choose).
A security problem: privately, as [SECURITY.md](SECURITY.md) says.

## Contributing

[AGENTS.md](AGENTS.md) has the words, the layout, the rules (E1 to E8) and the checks. The repository's
[CONTRIBUTING.md](https://github.com/localixai/plugins/blob/main/CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE). The two typefaces in `assets/` have [their own](assets/NOTICE.md).

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
