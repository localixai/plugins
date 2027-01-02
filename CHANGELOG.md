# Changelog

What changed in the hub itself: the repository, the marketplace and the docs' site. Each plugin keeps its
own changelog in its folder.

## Unreleased

- **A plugin's folder says where it stands:** `plugins/` are current, `experimental/` may still change
  (localix-loop, rethink-anything, demo-anything), `archive/` is over. An installed plugin updates as before.
- **awake is archived:** out of the marketplace, its code and docs in `archive/awake`. Once the marketplace
  updates, Claude Code no longer loads an installed copy: uninstall it, or run the zip of its last release, 0.4.0,
  with `claude --plugin-dir`.
- **Every plugin's folder has one shape.** The README is the plugin's page, its docs are beside it in `docs/`,
  the pictures in `assets/`, the tests in `test/`, the guide for changing it in `AGENTS.md`. `scripts/check` holds
  them to it, and every link to a file that exists. What was the same in each (how to contribute, where to get
  help) stands once, at the root.
- **The README is one screen:** a card for each current plugin, a row for each experiment.
- **The site is the docs alone,** localix.ai/plugins/docs, drawn from the plugins' own folders and grouped by
  plugin. The landing and the plugins' pages are gone; their addresses lead to this repository.
  rethink-anything, test-anything and demo-anything have their docs there too.
- **rethink-anything joins the hub** (`experimental/rethink-anything`): algorithmic analysis for any system, with a
  judge that keeps only what is proven better.
- **explain-anything joins the hub** (`experimental/explain-anything`): any idea as a page you can play, open and turn, and
  as a film for a post.
- **computer-use joins the hub** (`experimental/computer-use`): an agent works the apps of a Mac, in Claude Code, Codex
  or any other client, and asks in a window of its own. It was a part of Localix Code before.
- The checks of the whole repository (shell scripts, keys, links) and `setup` are at its root, no longer in
  tokendoctor's folder. The bug form lists every plugin.
- **One line installs a plugin:** `claude plugin install <name> --marketplace localixai/plugins`
  (Claude Code 2.1.292 or later).
- **The marketplace says more before an install:** a category and tags for every plugin, and
  localix-twin's author, licence and page. localix-twin is at 0.2.1.
- A release moves the Agent Plugins manifest's version too, and its zip leaves out what a plugin is
  built from.
- **dispatch joins the hub** (`plugins/dispatch`): sends each task to the agent that already did the
  work, wakes it with its memory, and queues the rest by priority.
  `claude plugin install dispatch@localix-lab`.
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
- **localix-twin is listed**, from its own repository: a `git-subdir` source (`localixai/localix-twin`,
  `plugin/`, pinned to `v0.1.0`). `claude plugin install localix-twin@localix-lab`. The marketplace
  check validates an external entry's shape and pin, and its manifest where the clone is beside.
