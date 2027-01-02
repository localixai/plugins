# Localix Lab plugins

Localix Lab's Claude Code plugins in one repository and one marketplace, `localix-lab`. GitHub
`localixai/plugins` (until 2026-12 `localixai/tokendoctor`; the old address redirects, so never
create a repository named `tokendoctor` again). Each plugin is its own product with its own guide:
read it before changing that plugin.

## Layout

| Path | What it is |
| --- | --- |
| `.claude-plugin/marketplace.json` | The marketplace: one entry per plugin, its source `./plugins/<name>` or `./experimental/<name>`, or a `git-subdir` of another Localix Lab repository pinned to a tag (localix-twin: `localixai/localix-twin`, `plugin/`) |
| `plugins/<name>/` | The current plugins: tokendoctor, dispatch, test-anything |
| `experimental/<name>/` | The experiments: localix-loop, rethink-anything, demo-anything, explain-anything, computer-use. In the marketplace too, tagged `experimental` |
| `archive/<name>/` | Plugins no longer offered: awake. Out of the marketplace, the checks, CI and the docs' site; nothing in them is kept up |
| `site/` | localix.ai/plugins/docs: every plugin's `docs/` drawn as one site. No landing: localix.ai/plugins and /plugins/&lt;name&gt; lead to this repository. Its guide is `site/README.md` |
| `assets/` | The lab's bird; `cards/`, a picture of each current plugin for posts; `social-dark.png`, the repository's picture on GitHub and in the docs' link previews |
| `scripts/check` | The one entry point of the checks: the hub's own, then each plugin's |
| `scripts/check-marketplace.mjs`, `scripts/check-plugins.mjs` | The list and what it says of each plugin (H2); the shape and the size of the folders, and every link of our Markdown (H6, H7) |
| `scripts/release.mjs` | A plugin's release: bump, changelog, check, commit, tag `<name>-v<version>`, push; in CI the notes and the zip |
| `scripts/cards.mjs` | Draws `assets/cards/` and `assets/social-dark.png` |
| `scripts/setup`, `scripts/tools.sh` | Wires the git hooks, once after cloning; the pinned shellcheck and gitleaks |
| `.githooks/` | pre-commit `scripts/check --fast`, pre-push `scripts/check` |
| `.github/workflows/` | `ci.yml` (the hub's checks and one job a plugin), `site.yml` (the docs' site), `release.yml` (a plugin's GitHub release from its tag) |

## A plugin's folder

The same in every plugin, so a person who knows one finds their way in the next (H7):

| Path | What it is |
| --- | --- |
| `.claude-plugin/` | `plugin.json` and the icon |
| `README.md` | The plugin's page: what it is, install, how it works, measured, the way to the docs. The same head and foot in each |
| `docs/` | The docs, a page a file, `getting-started.md` first. A fact stands in one place: the README is the page, the docs the reference |
| `assets/` | The logo and the pictures of the README and the docs |
| `CHANGELOG.md`, `SECURITY.md`, `LICENSE` | What changed for a person; what it reads, writes and sends |
| `AGENTS.md` | The guide for changing it: the layout, the rules with their ids, the checks. `.claude/CLAUDE.md` loads it for an agent working in the folder |
| `skills/`, `agents/`, `hooks/`, `bin/`, `.mcp.json` | What Claude Code loads |
| `lib/`, `scripts/` | The code, and the entry points the hooks and the skills run |
| `source/`, `dist/` | Where a plugin is built from TypeScript: the workspace, and the committed bundle that runs |
| `test/` | The tests; those of a hooks module in `test/mod/` (`claude plugin test`) |
| `bench/`, `results/`, `examples/` | The measurements behind the README's figures |
| `plugin.json`, `hooks.json`, `mcp.json` | In test-anything, demo-anything and computer-use: the same plugin for a client of Agent Plugins |

## Commands

| Command | |
| --- | --- |
| `scripts/check` | Everything, static checks and tests. Run it before calling a change done; the pre-push hook and CI run it. |
| `scripts/check --fast` | Static checks only, seconds. The pre-commit hook. |
| `scripts/check <name>…` | The hub's own checks and only these plugins; `--hub` the hub's alone. |
| `npm run check` in `site/` | The docs' site: its layers, types, build, and the docs' links and anchors. |
| `claude plugin validate .` | The marketplace as Claude Code reads it. |
| `claude --plugin-dir plugins/<name>` | A plugin's working tree in a real session, without installing it. |
| `scripts/release.mjs <name> <version> --push` | Release one plugin (`--dry` first). |

## Rules

| Id | Rule | Checked by |
| --- | --- | --- |
| H1 (LS-GATE-1) | **One entry point.** `scripts/check` runs by hand, in the hooks and in CI; a plugin with its own `scripts/check` gets the same mode, any other runs `npm test`. | `.github/workflows/ci.yml`, `.githooks/` |
| H2 | **The marketplace is the one list.** A plugin is in the hub when it has an entry in `marketplace.json` whose description is its `plugin.json`'s word for word, and either a folder under `plugins/` or `experimental/`, or an external source: `git-subdir` (`url` the repository's full `https://github.com/…` address: Claude Code clones an `owner/name` over SSH, which fails for anyone without a GitHub key; `path`) or `github` (`repo`) of another `localixai` repository, `ref` a tag `vX.Y.Z` or `sha` a full commit, never a branch. An external plugin is released and checked from its own repository (H3, H4 do not reach it) and its entry's `ref` moves with each of its releases. The README shows the same plugins. | `scripts/check-marketplace.mjs` (an external plugin's manifest is compared only where the sibling clone `../<repo>` exists; CI skips it and says so) |
| H3 | **A plugin stays its own product.** Its code, tests, docs, guide, changelog and version live in its folder; it reads nothing from another plugin's folder. A change touches one plugin, or the hub alone. | review |
| H4 | **A release is per plugin, by `scripts/release.mjs` only.** It moves the manifests' version and the changelog's Unreleased together and tags `<name>-v<version>` (a plugin's first release may keep the version its manifests started with); `release.yml` publishes the GitHub release from that changelog section, with the plugin as `<name>-<version>.zip` (its folder less pictures, tests, benches and the guide; `claude --plugin-dir <zip>` runs it) and the zip's SHA-256, never by hand. tokendoctor's tags before the move are `v*`, each with a `tokendoctor-v*` beside it that holds the release. | `scripts/release.mjs verify` in `release.yml` |
| H5 | **tokendoctor's installs from before the move keep working.** People who added `localixai/tokendoctor` keep that marketplace's name (`tokendoctor`) and get updates from here through GitHub's redirect: never rename a plugin, never create a repository named `tokendoctor`. The other plugins were never announced from their old repositories, which are deleted. | review |
| H6 | **What a person installs is the plugin's whole folder.** Claude Code copies the plugin's folder as it is, and looks at its top for packages to install. So nothing there is over 5 MB (Anthropic's directory refuses it), a workspace with its `package.json` and lock file stands in `source/` and not at the top (with one there Claude Code warns that packages were not installed), there is no `CLAUDE.md` at the top (it is not loaded from a plugin; strict validation fails on it), and `claude plugin validate <folder> --profile directory --strict` passes. | `scripts/check-plugins.mjs`; the validation by hand |
| H7 (LS-DOC-2) | **Every plugin's folder has one shape,** the table above. A new name at a plugin's top takes its row in `scripts/check-plugins.mjs` first. What is the same for all of them (how to contribute, where to get help) is the repository's, once. | `scripts/check-plugins.mjs` |
| H8 (LS-DOC-8) | **Every link leads somewhere.** A link or a picture in our Markdown names a file, and a heading, that exists; a plugin's stays inside its folder, or is a full address. A page moved on the docs' site keeps its old address by a line in `site/public/_redirects`. | `scripts/check-plugins.mjs`, `npm run check` in `site/`; the redirects by review |
| H9 | **A plugin's folder is its status.** `plugins/` is current, `experimental/` may still change or end, `archive/` is over. To change it: `git mv` the folder, then its marketplace entry (source and tag; none for the archive), its addresses in the manifests, the README, `site/content/nav.ts`, `site/public/_redirects` and its CI job. The name never changes (H5), and an installed plugin follows its entry to the new folder. | `scripts/check-marketplace.mjs`, `scripts/check-plugins.mjs` |
