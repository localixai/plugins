# Localix Lab plugins

Localix Lab's Claude Code plugins in one repository and one marketplace, `localix-lab`. GitHub
`localixai/plugins` (until 2026-12 `localixai/tokendoctor`; the old address redirects, so never
create a repository named `tokendoctor` again). Each plugin is its own product with its own guide:
read it before changing that plugin.

## Layout

| Path | What it is |
| --- | --- |
| `.claude-plugin/marketplace.json` | The marketplace: one entry per plugin, its source `./plugins/<name>` |
| `plugins/tokendoctor/` | tokendoctor; guide `plugins/tokendoctor/AGENTS.md` (rules T1–T15) |
| `plugins/awake/` | awake, also an Agent Plugins core package; guide `plugins/awake/AGENTS.md` |
| `plugins/localix-loop/` | localix-loop; guide `plugins/localix-loop/AGENTS.md` (rules L1–L7). Its old site is in `site/` there until the hub's site takes its pages |
| `scripts/check` | The hub's one entry point: the marketplace, then each plugin's own checks |
| `scripts/check-marketplace.mjs` | Every entry's folder holds a plugin of that name with the same description |
| `.githooks/` | pre-commit `scripts/check --fast`, pre-push `scripts/check`; `plugins/tokendoctor/scripts/setup` wires them |
| `.github/workflows/` | `ci.yml` (the marketplace and one job per plugin), `site.yml` (the site) |
| `site/` | The site (tokendoctor.localix.ai today; plugins.localix.ai next) |
| `assets/` | The lab's bird for the README |

## Commands

| Command | |
| --- | --- |
| `scripts/check` | The marketplace and every plugin, static checks and tests. Run it before calling a change done; the pre-push hook and CI run it. |
| `scripts/check --fast` | Static checks only, seconds. The pre-commit hook. |
| `scripts/check <name>…` | Only these plugins. |
| `claude plugin validate .` | The marketplace as Claude Code reads it. |
| `claude --plugin-dir plugins/<name>` | A plugin's working tree in a real session, without installing it. |

## Rules

| Id | Rule | Checked by |
| --- | --- | --- |
| H1 (LS-GATE-1) | **One entry point.** `scripts/check` runs by hand, in the hooks and in CI; a plugin with its own `scripts/check` gets the same mode, any other runs `npm test`. | `.github/workflows/ci.yml`, `.githooks/` |
| H2 | **The marketplace is the one list.** A plugin is in the hub when it has a folder under `plugins/` and an entry in `marketplace.json` whose description is its `plugin.json`'s word for word; the README's table lists the same plugins. | `scripts/check-marketplace.mjs`; the README by review |
| H3 | **A plugin stays its own product.** Its code, tests, guide, changelog and version live in its folder; it reads nothing from another plugin's folder. A change touches one plugin, or the hub alone. | review |
| H4 | **A release is per plugin.** Bump the plugin's version, move its changelog's Unreleased under it, tag `<name>-v<version>` (tokendoctor's tags before the move are `v*`). People update with `claude plugin marketplace update localix-lab`. | review |
| H5 | **Installs from before the move keep working.** People who added `localixai/tokendoctor`, `localixai/awake` or `localixai/localix-loop` keep their marketplace's old name and get updates from here; never rename a plugin. | review |
