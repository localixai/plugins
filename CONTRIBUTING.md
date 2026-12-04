# Contributing

Each plugin lives in its own folder under `plugins/`, with its own guide (`AGENTS.md`), tests and
`CONTRIBUTING.md`. Read that plugin's guide before changing it.

```sh
scripts/check              # the marketplace, then every plugin's static checks and tests
scripts/check --fast       # the static checks only, seconds
scripts/check awake        # one plugin
claude --plugin-dir plugins/<name>   # a plugin's working tree in a real session, without installing it
```

`scripts/setup` in `plugins/tokendoctor` wires the git hooks for the whole repository: pre-commit
runs `scripts/check --fast`, pre-push `scripts/check`.

## Releases

Each plugin is released on its own, from an up-to-date `main`, once what changed is written under
**Unreleased** in its changelog:

```sh
scripts/release.mjs <name> <version> --dry    # what it would do
scripts/release.mjs <name> <version> --push   # bump, move Unreleased, check, commit, tag, push
```

The tag is `<name>-v<version>`. Its workflow (`.github/workflows/release.yml`) checks the tag
against the plugin's manifests and changelog again, runs the plugin's checks, and publishes the
GitHub release titled `<name> <version>` with the changelog's section as its notes. People get it
with `claude plugin marketplace update localix-lab`.

## A new plugin

A new plugin gets a folder under `plugins/`, an entry in `.claude-plugin/marketplace.json` with
the description of its `plugin.json` word for word, and either its own `scripts/check` or an
`npm test`. One pull request changes one plugin, unless the change is to the hub itself. A plugin of
another Localix Lab repository takes only an entry, a `git-subdir` source pinned to a release tag
(rule H2 in `AGENTS.md`).
