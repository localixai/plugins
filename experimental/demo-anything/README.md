<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="demo-anything">
  </picture>
</p>

<h1 align="center">demo-anything</h1>

<p align="center">
  <strong>Your coding agent films a polished demo of your app</strong>
  <br>
  Write a short scenario, or let your agent write it. demo-anything plays it like a person, records it
  sharp at 2x and cuts it: the camera moves in on each action, waits go, captions are laid over. Out
  come an MP4, a GIF for your README and a poster.
</p>

<p align="center">
  <a href="https://github.com/localixai/plugins/actions/workflows/ci.yml"><img src="https://github.com/localixai/plugins/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/github/v/tag/localixai/plugins?filter=demo-anything-v*&label=version&color=black" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/web%20%C2%B7%20desktop%20%C2%B7%20phone-black" alt="Web, desktop and phone apps">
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
  <img src="examples/notes/demo.gif" width="860" alt="A notes app filmed by demo-anything: a title card, the pointer gliding to New note, a title and a note typed at a human pace while the list beside them updates, then a search for Lisbon">
</p>

> [!NOTE]
> **Experimental.** The scenario format may change before 1.0.

## Install

```sh
claude plugin install demo-anything --marketplace localixai/plugins
```

Restart Claude Code, start your app and ask your agent:

> Make a 20-second demo of http://localhost:5173 for the README: create a note, search for it.

It reads the page, writes a short scenario, tries it, films it, looks at the frames and cuts the take again
until it is right. It needs Node 20.6 or newer and ffmpeg on `PATH`, and fetches Playwright and a headless
Chromium once. The folder is also an Agent Plugins 1.1 package, for any other client.

## What it does

| Feature | What you get |
| --- | --- |
| **Plays your app like a person** | The pointer glides on an eased path (real mouse moves, so hover styles show), clicks leave a ripple, keys come at an uneven human pace. |
| **Records sharp** | Chromium's own screencast at full pixel density, up to 60 frames a second; text stays sharp when the camera moves in. |
| **Frames whole things** | The camera moves in on each action with its row or list, never splits a line of text or a control at the edge, and holds still while things happen. |
| **Cuts it for you** | Page loads and waits are cut or sped up; captions stay for their reading time and never cover what the film shows. |
| **An edit the agent can change** | Every choice the automatic edit made can be printed, replaced and rendered again, with no new filming. |
| **Files ready to post** | An MP4 with chapters, a GIF under 8 MB for a README, a poster, and a sheet of frames to check the film at a glance. |
| **Phones and desktop apps** | A 9:16 film of a phone view, or an app in a [twin](https://localix.ai/twin/) on a Mac with its own pointer and camera. |

## How it works

A scenario is a short JSON file. Targets are what a person sees: a role and a name, a label, a placeholder, a
text.

```json
{
  "url": "http://localhost:5173",
  "title": "Notes, in twenty seconds",
  "steps": [
    { "click": { "role": "button", "name": "New note" } },
    { "type": "Groceries for Sunday", "into": { "label": "Title" } },
    { "caption": "Every note saves as you type" },
    { "type": "lisbon", "into": { "placeholder": "Search notes" } },
    { "click": { "role": "option", "name": "Trip to Lisbon" } },
    { "pause": 1200 }
  ]
}
```

```mermaid
flowchart LR
  scenario["demo.json"] --> play["Play: Playwright or twin"]
  play --> frames["Frames + timeline"]
  frames --> plan["Plan: camera, cuts, captions"]
  plan --> ffmpeg["ffmpeg"]
  ffmpeg --> out["MP4 · GIF · poster · sheet"]
```

Playing writes down every action with its time and place, and the edit is planned from that timeline alone. It
becomes one ffmpeg filter graph, so a take can be cut again without filming again. The plugin starts no model
and sends nothing anywhere: your agent writes the scenario and judges the film.

## Measured

| Case | Record | Render | Film | Render ÷ film | MP4 | GIF |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Notes app, scenario by hand | 20.6 s | 12.9 s | 22.9 s, 1920x1080, 60 fps | 0.56 | 1.44 MB | 4.46 MB |
| Flashcards: make a deck, add 3 cards, study one | 38.8 s | 17.2 s | 39.9 s | 0.43 | 1.76 MB | 6.06 MB |
| A landing page, scroll tour | 15.4 s | 8.3 s | 17.5 s | 0.48 | 2.28 MB | 6.27 MB |
| The same page as a phone, 9:16 | 15.7 s | 7.0 s | 17.8 s, 1080x1920 | 0.39 | 1.48 MB | 4.14 MB |
| TextEdit in a macOS twin | 26.6 s | 7.0 s | 16.3 s | 0.43 | 0.99 MB | 6.19 MB |

The first `check` after an install fetched Playwright and Chromium (240 MB on disk) and finished in 12.9 s.
The screencast at forced 2x gives 58.5 frames a second at 49.6 dB against a lossless screenshot, where a video
recording gives 25 at 8.5 dB and a screenshot per frame 10 to 20.

<sub>Source: [`examples/results.json`](examples/results.json), on an Apple silicon MacBook; the
scenarios are in [`examples/`](examples/).</sub>

## FAQ

<details>
<summary><strong>Does it need an AI model?</strong></summary>

Not of its own. The tools run the scenario as written; the agent that loads the plugin writes the
scenario and decides the edit with its own model.

</details>

<details>
<summary><strong>Why not record the screen and edit the video?</strong></summary>

The film is cut from what was played, not from pixels: every click and keystroke is written down
with its time and place, so the camera knows where to go before it moves, waits are cut exactly,
and a take can be cut again in seconds with a different zoom or GIF width.

</details>

## Documentation

| Page | What it covers |
| --- | --- |
| [Getting started](docs/getting-started.md) | The first film, the files it makes, the tools |
| [The scenario and the edit](docs/scenario.md) | How it plays, the camera, the captions, cutting a take again |
| [The `demo` skill](skills/demo/SKILL.md) | Every step, target and edit parameter with its default, and what a good film looks like |

The same pages, with a search: [localix.ai/plugins/docs](https://localix.ai/plugins/docs/demo-anything).

## Support

demo-anything is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

Questions and bugs: [open an issue](https://github.com/localixai/plugins/issues/new/choose).
A security problem: privately, as [SECURITY.md](SECURITY.md) says.

## Contributing

[AGENTS.md](AGENTS.md) has the layers, the rules and the checks. The repository's
[CONTRIBUTING.md](https://github.com/localixai/plugins/blob/main/CONTRIBUTING.md) says how to send a change.

## License

[MIT](LICENSE). Inter (`assets/inter.woff2`) is under the SIL Open Font License.

<p align="center">
  <sub>Made by <a href="https://localix.ai">Localix Lab</a> · Exploring what's next, and making it.</sub>
</p>
