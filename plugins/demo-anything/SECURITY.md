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
  cookies or logins of yours. The page runs as it would for any visitor (`source/apps/cli/src/browser.ts`).
- It writes only into the output folder (`--out`, else beside the scenario) and reads the scenario
  and the files it names.
- It runs `ffmpeg`, `ffprobe` and, when present, `gifsicle` on those files. For a `twin:` scenario
  it runs the `twin` command, and a `run` step's command runs inside the twin, not on your machine
  (`source/apps/cli/src/twin.ts`).
- It starts no model. What a tool answers (a page's accessibility tree, a report, stills) goes to
  the agent that called it, and through it to that agent's model.
- The first start downloads Playwright 1.65.2's two packages from the npm registry into the
  plugin's data folder (`PLUGIN_DATA`, Claude Code's `CLAUDE_PLUGIN_DATA`, else
  `~/.cache/demo-anything`), refuses them unless their SHA-256 matches the sums pinned in
  `source/apps/plugin/src/runtime.ts`, and lets Playwright download its headless Chromium from its own
  servers there, once (`source/apps/plugin/src/launch.ts`). Nothing else
  leaves the machine, and it sends no telemetry.
- Its MCP server runs only these commands, on the absolute paths the agent gives (relative to the
  project only where the client names one); an inline edit is written to the take's `edit.json`
  (`source/apps/plugin/src/mcp.ts`).
