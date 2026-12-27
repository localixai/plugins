# Getting started

demo-anything lets your agent film your app. The agent writes a short scenario, the plugin plays it like a
person, records it at 2x and cuts it into an MP4, a GIF and a poster.

## Install

In Claude Code:

```sh
claude plugin install demo-anything --marketplace localixai/plugins
```

Before Claude Code 2.1.292 that takes two commands: `claude plugin marketplace add localixai/plugins`,
then `claude plugin install demo-anything@localix-lab`.

Restart Claude Code. It needs Node 20.6 or newer and ffmpeg on `PATH`. The first tool call fetches Playwright
(checked against pinned sums) and a headless Chromium into the plugin's data folder, once.

The folder is also an Agent Plugins package: another client reads `plugin.json`, `mcp.json` and `skills/`.

## The first film

Start your app and ask your agent:

> Make a 20-second demo of http://localhost:5173 for the README: create a note, search for it.

It reads the page with `inspect`, writes a [scenario](scenario.md), tries it with `check`, films it with
`record`, looks at the frames and cuts the take again with `render` until it is right.

You get four files: `demo.mp4` (H.264, 60 frames a second, with chapters), `demo.gif` under 8 MB for a README,
`poster.png`, and `sheet.png`, twelve frames across the film to check it at a glance.

## The tools

| Tool | What it gives the agent |
| --- | --- |
| `inspect` | The page's accessibility tree, to write steps from |
| `check` | Every step played at once, no video; the tree where a step fails |
| `record` | The film cut by the automatic edit, its files, and a report of sizes and times |
| `edit` | The take's automatic edit, every value spelled out |
| `render` | The take cut again with any part of the edit replaced |
| `frames` | Stills of the film at chosen seconds, full size |

## Desktop and phone apps

`"url": "twin:<name>"` films an app in a twin, a virtual machine of [twin](https://localix.ai/twin/) on a Mac, with
twin's own pointer, click rings and camera.
