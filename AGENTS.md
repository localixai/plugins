# Localix Lab plugins

Localix Lab's Claude Code plugins in one repository and one marketplace, `localix-lab`. GitHub
`localixai/plugins` (until 2026-12 `localixai/tokendoctor`; the old address redirects, so never
create a repository named `tokendoctor` again). Each plugin is its own product with its own guide:
read it before changing that plugin.

## Layout

| Path | What it is |
| --- | --- |
| `.claude-plugin/marketplace.json` | The marketplace: one entry per plugin, its source `./plugins/<name>`, or a `git-subdir` of another Localix Lab repository pinned to a tag (localix-twin: `localixai/localix-twin`, `plugin/`) |
| `plugins/tokendoctor/` | tokendoctor; guide `plugins/tokendoctor/AGENTS.md` (rules T1–T15) |
| `plugins/awake/` | awake, also an Agent Plugins core package; guide `plugins/awake/AGENTS.md` |
| `plugins/localix-loop/` | localix-loop; guide `plugins/localix-loop/AGENTS.md` (rules L1–L7) |
| `plugins/rethink-anything/` | rethink-anything; guide `plugins/rethink-anything/AGENTS.md` (rules R1–R12). No page on the site yet: its docs are in its folder |
| `plugins/dispatch/` | dispatch; guide `plugins/dispatch/AGENTS.md` (rules D1–D7) |
| `plugins/test-anything/`, `plugins/demo-anything/` | test-anything and demo-anything, also Agent Plugins packages; guides `plugins/<name>/AGENTS.md`. Each is built from a TypeScript workspace in its `source/` |
| `scripts/check` | The hub's one entry point: the marketplace, then each plugin's own checks |
| `scripts/check-marketplace.mjs` | Every entry is a plugin of that name with the same description: a local folder, or an external source's shape and, with the sibling clone present, its manifest |
| `scripts/release.mjs` | A plugin's release: bump, changelog, check, commit, tag `<name>-v<version>`, push; in CI the notes (the changelog's section and the install lines) and the zip (`pack`) |
| `.githooks/` | pre-commit `scripts/check --fast`, pre-push `scripts/check`; `plugins/tokendoctor/scripts/setup` wires them |
| `.github/workflows/` | `ci.yml` (the marketplace and one job per plugin), `site.yml` (the site), `release.yml` (a plugin's GitHub release from its tag) |
| `site/` | localix.ai/plugins (plugins.localix.ai redirects there): the hub, a page per plugin (`content/products/`), the docs (`content/docs/<plugin>/`). Its guide is `site/README.md` |
| `assets/` | The lab's bird for the README, and the repository's picture on GitHub (`site/scripts/og.mjs` draws it) |

## Commands

| Command | |
| --- | --- |
| `scripts/check` | The marketplace and every plugin, static checks and tests. Run it before calling a change done; the pre-push hook and CI run it. |
| `scripts/check --fast` | Static checks only, seconds. The pre-commit hook. |
| `scripts/check <name>…` | Only these plugins. |
| `claude plugin validate .` | The marketplace as Claude Code reads it. |
| `claude --plugin-dir plugins/<name>` | A plugin's working tree in a real session, without installing it. |
| `scripts/release.mjs <name> <version> --push` | Release one plugin (`--dry` first). |

## Rules

| Id | Rule | Checked by |
| --- | --- | --- |
| H1 (LS-GATE-1) | **One entry point.** `scripts/check` runs by hand, in the hooks and in CI; a plugin with its own `scripts/check` gets the same mode, any other runs `npm test`. | `.github/workflows/ci.yml`, `.githooks/` |
| H2 | **The marketplace is the one list.** A plugin is in the hub when it has an entry in `marketplace.json` whose description is its `plugin.json`'s word for word, and either a folder under `plugins/` or an external source: `git-subdir` (`url` the repository's full `https://github.com/…` address: Claude Code clones an `owner/name` over SSH, which fails for anyone without a GitHub key; `path`) or `github` (`repo`) of another `localixai` repository, `ref` a tag `vX.Y.Z` or `sha` a full commit, never a branch. An external plugin is released and checked from its own repository (H3, H4 do not reach it) and its entry's `ref` moves with each of its releases. The README's table lists the same plugins. | `scripts/check-marketplace.mjs` (an external plugin's manifest is compared only where the sibling clone `../<repo>` exists; CI skips it and says so); the README by review |
| H6 | **What a person installs is the plugin's whole folder.** Claude Code copies `plugins/<name>/` as it is, and looks at its top for packages to install. So nothing there is over 5 MB (Anthropic's directory refuses it), a workspace with its `package.json` and lock file stands in `source/` and not at the top (with one there Claude Code warns that packages were not installed), there is no `CLAUDE.md` (it is not loaded from a plugin; strict validation fails on it), and `claude plugin validate <folder> --profile directory --strict` passes. | `scripts/check-marketplace.mjs` (sizes, `CLAUDE.md`, a lock file at the top); the validation by hand |
| H3 | **A plugin stays its own product.** Its code, tests, guide, changelog and version live in its folder; it reads nothing from another plugin's folder. A change touches one plugin, or the hub alone. | review |
| H4 | **A release is per plugin, by `scripts/release.mjs` only.** It moves both manifests' version and the changelog's Unreleased together and tags `<name>-v<version>` (a plugin's first release may keep the version its manifests started with); `release.yml` publishes the GitHub release from that changelog section, with the plugin as `<name>-<version>.zip` (its folder less tests, benches and contributor files; `claude --plugin-dir <zip>` runs it) and the zip's SHA-256, never by hand. tokendoctor's tags before the move are `v*`, each with a `tokendoctor-v*` beside it that holds the release. | `scripts/release.mjs verify` in `release.yml` |
| H5 | **tokendoctor's installs from before the move keep working.** People who added `localixai/tokendoctor` keep that marketplace's name (`tokendoctor`) and get updates from here through GitHub's redirect: never rename a plugin, never create a repository named `tokendoctor`. The other plugins were never announced from their old repositories, which are deleted. | review |
