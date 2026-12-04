# Changelog

What changed in the hub itself: the repository, the marketplace and the site. Each plugin keeps its
own changelog in its folder: [tokendoctor](plugins/tokendoctor/CHANGELOG.md),
[awake](plugins/awake/CHANGELOG.md), [localix-loop](plugins/localix-loop/CHANGELOG.md).

## Unreleased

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
