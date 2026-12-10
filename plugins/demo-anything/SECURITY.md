# Security

## Reporting a vulnerability

Please report it privately through
[GitHub's security advisories](https://github.com/localixai/plugins/security/advisories/new),
never in a public issue. Say what an attacker can do and how to reproduce it. You will get an
answer within a week; a fix goes out as a patch release with credit to you, unless you prefer
otherwise.

Only the latest release is supported.

## What demo-anything can reach

- It opens the scenario's address in a headless Chromium of its own, with a fresh profile: no
  cookies or logins of yours. The page runs as it would for any visitor (`apps/cli/src/browser.ts`).
- It writes only into the output folder (`--out`, else beside the scenario) and reads the scenario
  and the files it names.
- It runs `ffmpeg`, `ffprobe` and, when present, `gifsicle` on those files. For a `twin:` scenario
  it runs the `twin` command, and a `run` step's command runs inside the twin, not on your machine
  (`apps/cli/src/twin.ts`).
- `demo-anything plan` runs your `claude` command with the goal and the page's accessibility tree;
  that is the only step that sends anything to a model (`apps/cli/src/plan.ts`).
- As a plugin, the first start runs `npm install playwright@1.65.2` into the plugin's data folder
  (`CLAUDE_PLUGIN_DATA`, else `~/.cache/demo-anything`) and downloads Playwright's headless
  Chromium from Playwright's servers there, once (`apps/plugin/src/launch.ts`). Nothing else
  leaves the machine, and it sends no telemetry.
- Its MCP server runs only these commands, in the project folder; an inline edit is written to the
  take's `edit.json` (`apps/plugin/src/mcp.ts`).
