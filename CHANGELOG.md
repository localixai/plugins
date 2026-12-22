# Changelog

What changed in the hub itself: the repository, the marketplace and the site. Each plugin keeps its
own changelog in its folder: [tokendoctor](plugins/tokendoctor/CHANGELOG.md),
[awake](plugins/awake/CHANGELOG.md), [localix-loop](plugins/localix-loop/CHANGELOG.md),
[dispatch](plugins/dispatch/CHANGELOG.md).

## Unreleased

- **One line installs a plugin:** `claude plugin install <name> --marketplace localixai/plugins`
  (Claude Code 2.1.292 or later).
- **The marketplace says more before an install:** a category and tags for every plugin, and
  localix-twin's author, licence and page. localix-twin is at 0.2.1.
- **The site is localix.ai/plugins;** the old address redirects.
- A release moves the Agent Plugins manifest's version too, and its zip leaves out what a plugin is
  built from.
- **dispatch joins the hub** (`plugins/dispatch`): sends each task to the agent that already did the
  work, wakes it with its memory, and queues the rest by priority. Its page is
  plugins.localix.ai/dispatch. `claude plugin install dispatch@localix-lab`.
- **A shorter README**: the install, the table of plugins in their manifests' words, and the links.
- **demo-anything joins the hub** (`plugins/demo-anything`): your coding agent films a demo of your
  app; the edit is a default the agent can read and replace.
  `claude plugin install demo-anything@localix-lab`.
- **test-anything joins the hub** (`plugins/test-anything`): AI testers for any app, with MCP tools an
  agent composes itself and tests that replay with no model.
  `claude plugin install test-anything@localix-lab`.
- **One repository and one marketplace for Localix Lab's Claude Code plugins.** `localixai/tokendoctor`
  is now `localixai/plugins`; awake and localix-loop moved in with their history. Add the marketplace
  with `claude plugin marketplace add localixai/plugins` and install with
  `claude plugin install <name>@localix-lab`. Installs from the old addresses keep their marketplace's
  name and keep getting updates.
- **One site, plugins.localix.ai**: the plugins as a row, a page for each, and their docs under
  `/docs/<plugin>/`.
- **localix-twin is listed**, from its own repository: a `git-subdir` source (`localixai/localix-twin`,
  `plugin/`, pinned to `v0.1.0`). `claude plugin install localix-twin@localix-lab`. The marketplace
  check validates an external entry's shape and pin, and its manifest where the clone is beside.
