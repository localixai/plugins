# Changelog

All notable changes to demo-anything are written here. A release's section is its GitHub release's
notes, word for word: `scripts/release.mjs` in the hub turns **Unreleased** into the version.

<!-- A behaviour change adds its line under Unreleased in the same change (LS-DOC-5): what a
     person sees or can do now, in their words, not the code's. -->

## Unreleased

- **Docs of its own,** in the plugin's `docs/` folder and on localix.ai/plugins/docs: a first film, the scenario and the edit.
  The README is a page again. The address in `/plugin` leads to the plugin's folder on GitHub.

## 0.2.0

The first release, as a plugin of the Localix Lab marketplace.

- **A demo film from a short scenario.** `record` plays a `demo.json` in a real browser like a
  person (a gliding pointer, click ripples, typing at a human pace), records it at 2x pixel
  density and cuts it into an MP4 with chapters, a README GIF, a poster and a frame sheet. Desktop
  and phone apps are filmed through twin.
- **A camera that frames the action.** It comes in on each click, typing, hover and scroll target,
  framed with its row or list, never cutting a line of text or a control at the edge, and holds
  still while things happen; `"zoom": false` keeps a step wide.
- **Captions that cover nothing.** A caption stays for its reading time (`"hold": true` keeps it
  until the next), at the bottom or the top wherever it covers nothing near the action, scrolls
  included; when neither is free the film keeps a band below the picture, and the picture sits
  above it on a stage: a window with rounded corners, a hairline edge and a soft shadow, never a
  black margin.
- **An edit the agent can change.** `edit` prints the automatic edit with every value spelled out
  (camera taste, the shot list, cuts, caption reading time and places, the captions' words and
  times, title, output sizes); `render` cuts the take again with any part replaced, without filming
  again. `frames` takes stills at chosen seconds to look at up close.
- **Tools for the agent.** An MCP server with `inspect`, `check`, `record`, `edit`, `render` and
  `frames`, which the agent composes in any order, and the `demo` skill. An Agent Plugins 1.1
  plugin (`plugin.json`, `mcp.json`, `skills/`) and a Claude Code plugin in the `localix-lab`
  marketplace, with nothing to build: the first start fetches Playwright 1.65.2 (checked against
  pinned sums) and a headless Chromium into the plugin's data folder. Needs ffmpeg and Node 20.6
  or newer.
