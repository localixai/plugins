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

A new plugin gets a folder under `plugins/`, an entry in `.claude-plugin/marketplace.json` with
the description of its `plugin.json` word for word, and either its own `scripts/check` or an
`npm test`. One pull request changes one plugin, unless the change is to the hub itself.
