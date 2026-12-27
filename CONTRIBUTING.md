# Contributing

Thank you for helping. A change that fits the project's rules goes in fastest, so here is how the
repository works.

## Before you start

- **A bug:** open an issue with the bug form, or send the fix with a test that failed before it.
- **Anything larger than a fix:** open an issue first and say the problem and the outcome you want. A
  change agreed on before it is written is not written twice.
- **A security problem:** never in a public issue. [SECURITY.md](SECURITY.md) says where.

## Where things are

The current plugins are in `plugins/`, the experiments in `experimental/`, what is over in `archive/`. A plugin's
folder has everything in it: its README, docs, changelog, code, tests and
its guide, `AGENTS.md`, with the layout, the rules and the checks. Read that guide before changing the plugin.
The folders have [one shape](AGENTS.md#a-plugins-folder).

## Try and check

```sh
scripts/setup                        # once after cloning: the git hooks
claude --plugin-dir plugins/<name>   # or experimental/<name>: a plugin's working tree in a real session, without installing it
scripts/check <name>                 # one plugin, and the repository's own checks
scripts/check --fast                 # static checks only, seconds: the pre-commit hook
scripts/check                        # everything: the pre-push hook and CI
```

test-anything and demo-anything need [Bun](https://bun.sh). A change to a plugin's `docs/` also goes through
`npm run check` in `site/`, which draws them.

## Sending a change

- One change a pull request, for one plugin or for the repository itself, with its tests and its line under
  **Unreleased** in that `CHANGELOG.md`, in the words of a person who uses it.
- A rule of a guide has an id. Name the ones your change touches; a change that does not fit one is
  redesigned, never excepted in code.
- A figure in a README or the docs comes from a run whose result is in the repository. Change the run, then
  copy the figure.
- The checks pass before review; a hook is never skipped. English in code, docs and commits.

By contributing you agree that your work is licensed under the project's licence ([LICENSE](LICENSE)).

## A new plugin

A folder under `experimental/` in the common shape, an entry in `.claude-plugin/marketplace.json` with the
description of its `plugin.json` word for word, a row in the README (a card by `scripts/cards.mjs` once it is current), its docs
in `site/content/nav.ts`, and its own `scripts/check` or an `npm test`. `scripts/check` names what is missing. A
plugin of another Localix Lab repository takes only an entry, a `git-subdir` source pinned to a release tag (rule
H2 in `AGENTS.md`).

## Releases

Each plugin is released on its own, from an up-to-date `main`, once what changed is written under
**Unreleased** in its changelog:

```sh
scripts/release.mjs <name> <version> --dry    # what it would do
scripts/release.mjs <name> <version> --push   # bump, move Unreleased, check, commit, tag, push
```

The tag is `<name>-v<version>`. Its workflow (`.github/workflows/release.yml`) checks the tag
against the plugin's manifests and changelog again, runs the plugin's checks, and publishes the
GitHub release with the changelog's section as its notes. People get it with
`claude plugin marketplace update localix-lab`.
