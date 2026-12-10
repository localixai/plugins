# Security

## Reporting a vulnerability

Please report it privately through
[GitHub's security advisories](https://github.com/localixai/plugins/security/advisories/new),
never in a public issue. Say what an attacker can do and how to reproduce it. You will get an
answer within a week; a fix goes out as a patch release with credit to you, unless you prefer
otherwise.

Only the latest release is supported.

## What test-anything can reach

test-anything's MCP server runs as you, against the app your agent opens.

- **The app under test.** Your agent clicks, types and submits forms in it as a person would, so
  point it at a build or an account where that is safe, never at production data.
- **The model.** The plugin starts no model. What the page shows (its accessibility tree and
  screenshots) goes to the agent that calls the tools, and through it to that agent's model.
- **The network.** The browser reaches what the app loads. The link detector requests each link
  on the app's own origin once; it requests nothing on other origins. No telemetry is sent.
- **Files.** A run writes its folder (in the plugin's data folder, or `out` when the agent names
  one). On first start the launcher downloads Playwright's two packages from the npm registry and
  refuses them unless they match the SHA-256 sums pinned in `scripts/test-anything`; on first use
  Playwright downloads Chromium into the data folder.
- **A desktop app.** The macOS driver runs `twin` and `agent-desktop` in a twin you name; with
  `fresh` it clones that twin and removes the clone when the session ends.
