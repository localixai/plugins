<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="demo-anything">
  </picture>
</p>

<h1 align="center">demo-anything</h1>

<p align="center">
  <strong>Your coding agent films a polished demo of your app.</strong>
</p>

<p align="center">
  Write a short scenario, or let your agent write it. demo-anything plays it like a person,
  records it sharp at 2x and cuts it for you: the camera moves in on each action, waits are cut,
  captions laid over. Out come an MP4, a GIF for your README and a poster. Web apps on any OS;
  desktop and phone apps through twin on a Mac.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Node%2020.6%2B%20%C2%B7%20web%20%C2%B7%20macOS%20apps-black" alt="Node 20.6 or newer, web and macOS apps">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-it-does">What it does</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#measured">Measured</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="examples/notes/demo.gif" width="860" alt="A notes app filmed by demo-anything: a title card, the pointer gliding to New note, a title and a note typed at a human pace with the camera close on the editor, then a search for Lisbon">
</p>

> [!NOTE]
> Early: version 0.1. The scenario format may change before 1.0.

## Quick start

It is a Claude Code plugin in the Localix Lab marketplace. It needs Node 20.6 or newer and ffmpeg
on `PATH`.

```sh
claude plugin marketplace add localixai/plugins
claude plugin install demo-anything@localix-lab
```

Then ask for "a demo of my app". The agent gets one MCP tool per command (`inspect`, `check`,
`record`, `edit`, `render`, `frames`, `plan`) and the `demo` skill, which says what each can do and
what a good film looks like. The first command fetches Playwright and a headless Chromium into the
plugin's data folder, once: 12.9 s for the first `check`, with a 100.8 MiB download.

A scenario is a short JSON file. This one tours a landing page:

```json
{
  "url": "https://twin.localix.ai",
  "setup": [{ "click": { "role": "button", "name": "No thanks" } }],
  "steps": [
    { "caption": "A second computer for your agent" },
    { "hover": { "role": "link", "name": "Get started", "nth": 0 } },
    { "scroll": { "role": "heading", "name": "Documentation" } },
    { "hover": { "role": "link", "name": "Commands" } },
    { "pause": 1200 }
  ]
}
```

`check` plays it in seconds without filming; `record` films it into `demo.mp4`, `demo.gif`,
`poster.png` and `sheet.png`.

<details>
<summary><strong>In a terminal, or from source</strong></summary>

The plugin's command runs outside an agent too:
`node ~/.claude/plugins/cache/localix-lab/demo-anything/<version>/dist/launch.js record demo.json`.
From the hub's source (Bun):

```sh
git clone https://github.com/localixai/plugins && cd plugins/plugins/demo-anything
bun install
bun apps/cli/src/main.ts record fixtures/notes/demo.json --out out
```

</details>

## What it does

| Feature                          | What you get                                                                                                                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plays your app like a person** | The pointer glides on an eased path (real mouse moves, so hover styles show), clicks leave a ripple, keys come at an uneven human pace.                                                                                                                       |
| **Records sharp**                | Chromium's own screencast at full pixel density, up to 60 frames a second; text stays sharp when the camera moves in.                                                                                                                                         |
| **Frames whole things**          | The camera moves in on each click, typing, hover and scroll target with its row or list, never splits a line of text or a control at the edge, and holds still while things happen; `"zoom": false` keeps a step wide.                                        |
| **Cuts it for you**              | Page loads and waits are cut or sped up; captions stay for their reading time and never cover what the film shows; one ffmpeg pass writes every file.                                                                                                         |
| **An edit the agent can change** | `edit` prints every choice the automatic edit made (camera taste, the shot list, cuts, caption reading time and places, title, sizes); `render --edit` cuts the take again with any part replaced, no new filming; `frames` takes stills to look at up close. |
| **Files ready to post**          | MP4 (H.264, 60 fps, chapters), a GIF under 8 MB for a README, a poster and a frame sheet to check the film at a glance.                                                                                                                                       |
| **Finds a bad step fast**        | `demo-anything check` plays every step at once and prints the page's accessibility tree where one fails.                                                                                                                                                      |
| **Writes the scenario itself**   | `demo-anything plan <url> --goal "…"` asks headless Claude, checks the answer and sends failures back for a fix.                                                                                                                                              |
| **Phone shape**                  | `"output": {"aspect": "9:16"}` films a 390x844 phone view into a 1080x1920 video.                                                                                                                                                                             |
| **Desktop apps**                 | `"url": "twin:<name>"` films an app in a twin (a macOS VM) with twin's own pointer, click rings and camera.                                                                                                                                                   |

## Example: a scenario

```json
{
  "url": "http://localhost:5173",
  "title": "Notes, in twenty seconds",
  "steps": [
    { "chapter": "Write a note" },
    { "click": { "role": "button", "name": "New note" } },
    { "type": "Groceries for Sunday", "into": { "label": "Title" } },
    { "caption": "Every note saves as you type" },
    { "type": "lisbon", "into": { "placeholder": "Search notes" } },
    { "click": { "role": "option", "name": "Trip to Lisbon" } },
    { "pause": 1200 }
  ]
}
```

Targets are what a person sees: a role and a name from `demo-anything inspect <url>`, a label, a
placeholder, a text, or a selector. Every step and option is in [the skill](skills/demo/SKILL.md).

## How it works

```mermaid
flowchart LR
  scenario["demo.json"] --> play["Play: Playwright or twin"]
  play --> frames["Frames + timeline"]
  frames --> plan["Plan: camera, cuts, captions"]
  plan --> ffmpeg["ffmpeg"]
  ffmpeg --> out["MP4 · GIF · poster · sheet"]
```

Playing writes down every action with its time and place. The edit is planned from that timeline
alone, by pure functions: the camera's crop (always inside the frame, eased), which waits to cut,
where captions fall. It becomes one ffmpeg filter graph, so a take can be cut again without
filming again (`render <dir> --edit edit.json`). Nothing leaves your machine except what `plan` sends to
Claude.

## Measured

| Case                                                  | Record | Render |                      Film | Render ÷ film |     MP4 |     GIF |
| ----------------------------------------------------- | -----: | -----: | ------------------------: | ------------: | ------: | ------: |
| Notes app, scenario by hand                           | 20.5 s |  9.8 s | 22.8 s, 1920x1080, 60 fps |          0.43 | 1.07 MB | 3.08 MB |
| Notes app, scenario by `plan` (1 Claude run, 0 fixes) | 22.0 s | 11.7 s |                    24.3 s |          0.48 | 1.20 MB | 3.71 MB |
| Flashcards: make a deck, add 3 cards, study one       | 38.8 s | 17.2 s |                    39.9 s |          0.43 | 1.76 MB | 6.06 MB |
| A landing page, scroll tour                           | 15.4 s |  8.3 s |                    17.5 s |          0.48 | 2.28 MB | 6.27 MB |
| The same page as a phone, 9:16                        | 15.7 s |  7.0 s |         17.8 s, 1080x1920 |          0.39 | 1.48 MB | 4.14 MB |
| TextEdit in a macOS twin                              | 26.6 s |  7.0 s |                    16.3 s |          0.43 | 0.99 MB | 6.19 MB |

Rendering takes 0.39 to 0.48 of the film's length, down from 1.2 to 1.8 for the web films. One
ffmpeg pass decodes the frames once and writes the MP4, the frame sheet and the GIF's source
together; the camera is a crop that follows the frame clock rather than a perspective warp (27.0 s
to 5.9 s for the notes film's picture alone); and libx264 `medium` replaces `slow` at the same size
and 0.1 dB. Hardware H.264 used an eighth of the CPU but needed three to four and a half times the
bytes for about the same quality.

Installed as a plugin from a local marketplace: 112 files, 4.1 MB. The first `check` fetched
Playwright and Chromium into the plugin's data folder (240 MB on disk) and finished in 12.9 s; the
notes film then took 35.3 s through the MCP tool (20.5 s to record, 14.6 s to cut), and cutting
the same take again with an agent's own edit took 12.0 s, with no new filming.

How the recording is captured was measured first, on a page of small text with one element
moving every frame: the screencast at forced 2x gives 58.5 fps at 49.6 dB against a lossless
screenshot, where a video recording gives 25 fps at 8.5 dB and a screenshot per frame 10 to 20 fps.

<sub>Source: [`examples/results.json`](examples/results.json), on an Apple silicon MacBook; the
scenarios are in [`examples/`](examples/).</sub>

## Use

| Command                                                 | What it does                                                      |
| ------------------------------------------------------- | ----------------------------------------------------------------- |
| `demo-anything inspect <url>`                           | The page's accessibility tree, to write steps from                |
| `demo-anything check <demo.json>`                       | Plays every step at once, no video; the tree where a step fails   |
| `demo-anything record <demo.json> [--out dir]`          | Films and cuts: `demo.mp4`, `demo.gif`, `poster.png`, `sheet.png` |
| `demo-anything edit <dir>`                              | The take's automatic edit, every value spelled out as JSON        |
| `demo-anything render <dir> [--edit edit.json]`         | Cuts the take again with any part of the edit replaced            |
| `demo-anything frames <film> --at 1.5,4.2 [--width n]`  | Stills of the film at those seconds                               |
| `demo-anything plan <url> --goal "…" [--out demo.json]` | Writes the scenario with headless Claude, then checks it          |

Each is also an MCP tool of the same name. `record` prints the sizes and times as JSON. `plan` needs the `claude` CLI; desktop and phone apps
need [twin](https://twin.localix.ai) on a Mac.

## Documentation

| Doc                               | What it covers                                                                      |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| [The skill](skills/demo/SKILL.md) | Every step, target, edit parameter and its default, and what a good film looks like |
| [AGENTS.md](AGENTS.md)            | The layers, the rules and the checks, each with its id                              |
| [Changelog](CHANGELOG.md)         | What changed in each release                                                        |
| [Security](SECURITY.md)           | What demo-anything can reach on your machine, and how to report                     |

## FAQ

<details>
<summary><strong>Does it need an AI model?</strong></summary>

No. `check`, `record` and `render` run the scenario as written. Only `plan` asks Claude to write
one, and the Claude Code skill is for an agent that writes it for you.

</details>

<details>
<summary><strong>Why not record the screen and edit the video?</strong></summary>

The film is cut from what was played, not from pixels: every click and keystroke is written down
with its time and place, so the camera knows where to go before it moves, waits are cut exactly,
and a take can be cut again in seconds with a different zoom or GIF width.

</details>

<details>
<summary><strong>Can the camera cut a word in half?</strong></summary>

Not when it is at rest. At each click and after typing it records the lines of text and the
controls on screen, and frames the action with its row or list so that every one is either whole
in the frame or out of it. While it pans between two actions, the edge passes over text as any
camera does.

</details>

<details>
<summary><strong>Can a caption cover what the film shows?</strong></summary>

No. The recorder notes the layout around each target as it plays, and a caption goes at the bottom,
or else the top, only where it covers none of it for as long as it is up, scrolls included. When
neither is free, the film keeps a band below the picture and the captions sit there. A caption
stays for its reading time (about 1.2 s plus 60 ms a character, at least 2 s) unless the next one
starts first; `"ms"` sets its length and `"hold": true` keeps it until the next.

</details>

## Support

demo-anything is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

Questions and bugs: [open an issue](https://github.com/localixai/plugins/issues/new/choose).
A security problem: privately, as [SECURITY.md](SECURITY.md) says, never in a public issue.

## Contributing

Start with [AGENTS.md](AGENTS.md): the layers, the rules and the checks, each with its id.
[CONTRIBUTING.md](CONTRIBUTING.md) has how to build it, test it and send a change.

## License

[MIT](LICENSE). Inter (`apps/cli/assets/inter.woff2`) is under the SIL Open Font License.

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
