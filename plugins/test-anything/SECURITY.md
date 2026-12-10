# Security

## Reporting a vulnerability

Please report it privately through
[GitHub's security advisories](https://github.com/localixai/plugins/security/advisories/new),
never in a public issue. Say what an attacker can do and how to reproduce it. You will get an
answer within a week; a fix goes out as a patch release with credit to you, unless you prefer
otherwise.

Only the latest release is supported.

## What test-anything can reach

`test-anything` runs as you, against an app you point it at.

- **The app under test.** A persona clicks, types and submits forms in it as a person would, so
  point it at a build or an account where that is safe, never at production data.
- **The model.** `run` starts `claude -p` for each persona, with only the test-anything MCP tools
  allowed (`--tools ""`, `--strict-mcp-config`): a persona cannot run commands or read files. What
  the page shows (its accessibility tree and screenshots) goes to the model.
- **The network.** The browser reaches what the app loads. The link detector requests each link
  on the app's own origin once; it requests nothing on other origins. No telemetry is sent.
- **Files.** A run writes its folder (`runs/<time>` or `--out`) and the flows (`--tests`). On
  first use Playwright downloads Chromium into its own cache folder.
- **A desktop app.** The macOS driver runs `twin` and `agent-desktop` in a twin you name; with
  `--fresh` it clones that twin and removes the clone when the session ends.
