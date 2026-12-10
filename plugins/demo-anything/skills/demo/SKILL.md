---
name: demo
description: Film a polished demo video of the user's app (web, or a desktop or phone app in a twin) with demo-anything - inspect the page, write a demo.json scenario, check it, record it into an MP4, a README GIF, a poster and a frame sheet, then look at the result and re-cut the take with your own edit (camera shots, zoom, cuts, captions, title, sizes) without filming again. Use when asked for a demo, a video, a GIF for the README, a launch clip or a screen recording of the app.
---

# Filming a demo with demo-anything

demo-anything gives you primitives, not a fixed procedure. It plays a scenario like a person (a
gliding pointer, click ripples, typing at a human pace), records it at 2x pixel density, and cuts
it with an automatic edit: the camera comes in on each action and goes back out, waits are cut or
sped up, captions sit where they cover nothing. The automatic edit is a starting point. Every
choice it makes is a parameter you can read and replace, and a take can be cut again as often as
you like without filming it again. Use your own judgement about the story and the edit.

## The tools

The plugin's MCP server `demo-anything` has one tool per command. The same commands run in a shell
as `CLAUDE_PLUGIN_DATA=${CLAUDE_PLUGIN_DATA} node ${CLAUDE_PLUGIN_ROOT}/dist/launch.js <command>`
(a `demo-anything` from npm on PATH is used instead when there is one).

| Tool                          | Gives you                                                                                                                                                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inspect` `{url}`             | The page's accessibility tree: the roles and names targets are written from.                                                                                                                                          |
| `check` `{scenario}`          | Every step played at once with no video, in seconds: ok or FAIL with why, and the page as it was at a failure.                                                                                                        |
| `record` `{scenario, out?}`   | The take (frames, `timeline.json`) and the film cut by the automatic edit: `demo.mp4`, `demo.gif`, `poster.png`, `sheet.png` (12 frames across the film), and a report of sizes, seconds and where each caption went. |
| `edit` `{take}`               | The automatic edit with every value spelled out, as JSON in the shape `render` takes.                                                                                                                                 |
| `render` `{take, edit?}`      | The take cut again with any part of the edit replaced. No new filming; seconds to a minute.                                                                                                                           |
| `frames` `{film, at, width?}` | Stills of the film at chosen seconds, full size, to judge a moment as a viewer sees it.                                                                                                                               |
| `plan` `{url, goal}`          | A convenience: a scenario written by headless claude for a goal, then checked. Writing it yourself after `inspect` gives more control.                                                                                |

Needs ffmpeg on PATH and Node 20.6 or newer. The first command fetches Playwright 1.65.2 and a
headless Chromium into the plugin's data folder (once, said on stderr). Paths are relative to the
project.

## The edit you can change

`edit` prints this shape; pass back only the parts you change. Times are recording ms (the take's
`timeline.json` lists every event with its time and box), boxes and crops are viewport pixels.

| Part               | What it controls                                                                                                                                                                                                                                                                                                                        | Defaults                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `camera`           | The automatic shots' taste: `maxZoom` (closest), `minZoom` (not worth zooming below), `groupZoom` (a row or form is framed whole when it allows this much), `joinMs` (actions this close share a shot), `holdMs`, `moveMs`, `lookWidth`/`lookHeight` (a hovered or scrolled-to target bigger than this share of the view is not zoomed) | 1.6 (or `output.zoom`), 1.15, 1.3, 2600, 1300, 800, 0.8 x 0.6   |
| `shots`            | The camera's whole plan: `[{start, end, crop?: {cx, cy, width}}]`. Given, it replaces the automatic shots; a shot with no crop is wide, `[]` keeps the film wide. Crops are kept inside the view and no closer than 4x.                                                                                                                 | the automatic shots                                             |
| `cuts`             | Dead time (loads, waits): `keepMs` (shorter plays as filmed), `fastMs` (up to this plays `speed` times faster), longer loses its middle keeping `edgeMs` at each end                                                                                                                                                                    | 600, 1800, 4, 220                                               |
| `captions`         | `life` (reading time `max(min, base + perChar x length)`), `places` (one per caption: `auto`, `bottom`, `top`, or `band` below the picture for all), `marks` (every caption and chapter's `kind`, `text`, `at`, `until`, `hold`: new words or times)                                                                                    | 1200 + 60 ms a character, at least 2000; `auto`; the scenario's |
| `title`, `titleMs` | The title card's text (`null` drops it) and how long it shows                                                                                                                                                                                                                                                                           | the scenario's, 1800                                            |
| `output`           | `aspect` (`source`, `16:9`, `9:16`, `1:1`), `size`, `fps`, `zoom`, `gifWidth`, `gifMaxBytes` (the GIF, 24 fps, drops frames and then pixels to fit)                                                                                                                                                                                     | `source`, 1080, 60, 1.6, 960, 8 MiB                             |

## The scenario

```json
{
  "url": "http://localhost:5173",
  "title": "Optional title card, 1.8 s before the first step",
  "viewport": { "width": 1280, "height": 720, "scale": 2 },
  "theme": "dark",
  "output": { "aspect": "source", "size": 1080, "zoom": 1.6, "gifWidth": 960, "gifMaxMB": 8 },
  "setup": [{ "click": { "role": "button", "name": "Accept cookies" } }],
  "steps": [
    { "chapter": "Create a deck" },
    { "click": { "role": "button", "name": "New deck" } },
    { "type": "Spanish verbs", "into": { "label": "Deck name" }, "enter": true },
    { "caption": "Cards save as you type" },
    { "scroll": 600 },
    { "pause": 800 }
  ]
}
```

- `url`: an `http(s)://` address, a file next to `demo.json` (`index.html`), or `twin:<name>`.
- `setup`: steps played before filming starts (sign in, close banners, seed data). Not filmed.
- `output.aspect`: `source` (the viewport's shape), `16:9`, `9:16` (phone: the viewport becomes
  390x844 at 3x unless given) or `1:1`. `size` is the height (the width for 9:16 and 1:1).

Every step is an object with exactly one action key:

| Step      | Example                                                                   | What it does                                                                    |
| --------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `goto`    | `{"goto": "/settings"}`                                                   | Opens an address (relative to `url`); the load is cut from the film.            |
| `click`   | `{"click": {"role": "button", "name": "Save"}}`                           | Glides the pointer there and clicks.                                            |
| `hover`   | `{"hover": {"text": "Pricing"}}`                                          | Glides there and rests.                                                         |
| `type`    | `{"type": "Hello", "into": {"label": "Title"}, "enter": true, "cps": 14}` | Clicks the box (when `into`), types at a human pace, presses Enter when asked.  |
| `press`   | `{"press": "Meta+K"}`                                                     | A key or a chord.                                                               |
| `scroll`  | `{"scroll": 600}` or `{"scroll": {"text": "FAQ"}}`                        | An eased scroll by pixels, or until the target is in view.                      |
| `waitFor` | `{"waitFor": {"text": "Saved"}, "timeout": 10000}`                        | Waits for something to appear; the wait is cut from the film.                   |
| `pause`   | `{"pause": 800}`                                                          | Holds, so the viewer sees a result. Kept in the film.                           |
| `caption` | `{"caption": "Search reads titles and text", "ms": 3000}`                 | A caption for its reading time (`ms` to set it, `"hold": true` until the next). |
| `chapter` | `{"chapter": "Find it again"}`                                            | A larger title, and a chapter of the MP4.                                       |
| `run`     | `{"run": "open -a TextEdit"}`                                             | Twin targets only: a command in the twin, off camera.                           |

Targets, best first: `{"role": "button", "name": "Save"}` (roles and names exactly as `inspect`
prints them), `{"label": "Email"}`, `{"placeholder": "Search"}`, `{"text": "Pricing"}`,
`{"testId": "save"}`, a CSS selector string `"#save"`, or a point `[x, y]` in viewport pixels.
Add `"nth": 1` for the second match. Names match exactly first, then as a part of the text.

The camera comes in on each click, typing, hover and scroll target, framed with its row or list.
Add `"zoom": false` to one of those steps to keep the whole view, for example a hover that only
moves the pointer out of the way.

## Twin targets (desktop and phone apps)

`"url": "twin:<name>"` films a twin's screen with `twin record` and its own camera. Targets are
screen points from `twin screenshot <name>`; `run` steps prepare the app. Close system alerts in
`setup` before filming. Apple allows two running macOS twins at once: check `twin list` first.

## What a good demo looks like

- One story, 15 to 40 seconds. It opens on the app already in a useful state (`setup` does the
  getting there off camera) and ends on the result.
- Every frame's text is legible at the GIF's width. If a moment matters, the camera is on it.
- The camera is still while something happens, and moves between actions, not during them.
- A result is on screen long enough to read (about 600 to 1200 ms after an action), and no still
  screen lasts longer than that needs.
- Captions are short (under 50 characters), one idea each, and never cover what they talk about.
- Dark theme, unless the user asks otherwise.

Judge the film, not the report: read `sheet.png` at full size, then take `frames` at the moments
that matter (a caption up, a zoomed shot, the final state) and look at each one. When something is
off, decide whether the scenario is wrong (re-record) or the edit is (re-render with a change).

## One example

A take whose second shot frames a long list badly: the automatic camera came in at 1.6x on one row
and the viewer loses the list. Print the edit, then re-cut it with the list framed whole, its
caption kept on top, and a smaller GIF:

```json
{
  "shots": [
    { "start": 2100, "end": 3900, "crop": { "cx": 420, "cy": 260, "width": 760 } },
    { "start": 5200, "end": 7400, "crop": { "cx": 640, "cy": 380, "width": 1100 } }
  ],
  "captions": { "places": ["auto", "top"] },
  "output": { "gifWidth": 800 }
}
```

`render {take, edit}` writes the take's `edit.json` and the outputs again; look at the frames once
more before handing the film back.
