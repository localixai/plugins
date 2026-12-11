# Contributing

```sh
npm test                  # the core (lib/, scripts/), on Node 20 or newer
npm run test:mod          # the mod (hooks/ui.tsx; needs claude on PATH)
npm run validate          # the plugin's manifests and hooks, as Claude Code reads them
npm run sim               # the deterministic simulation: the same agent with and without the loop
claude --plugin-dir .     # the working tree in a real session, without installing it
```

`AGENTS.md` has the layout and the rules (L1–L7) every change keeps; cite the rule a change
touches.

## What a change has to keep

- **The judge decides, the agent proposes (L1).** Nothing the agent writes or says may end a loop
  as done, change the score or change what is protected. A test in `test/` shows it for every new
  verdict.
- **A defect gets a test first.** Reproduce it on a throwaway repository (`test/helpers.mjs`), see
  it fail, then fix it.
- **Never a commit (L4).** The loop saves versions as tree snapshots under `refs/localix-loop/`;
  it never touches the person's index, signing or hooks.
- **Silent without a loop (L3).** A hook in a session with no active loop prints nothing and calls
  no git.

## Figures

No number in the README or on the site is typed by hand. The real bench's come from
`bench/results/chain-<label>.json` through `node bench/src/summary.mjs`; the simulation's from
`bench/results/sim.json`, printed by `npm run sim`. A change to the judge, the guard or the brief
runs `npm run sim` again and keeps its result; the real bench runs only localix-loop's chain again
(`bench/README.md`).

## The site

The site is the hub's `site/`: this plugin's page is https://plugins.localix.ai/localix-loop (from
`site/content/products/localix-loop.ts`), its docs `site/content/docs/localix-loop/`. `npm run check` in `site/`
before a push that touches it; a push to `main` publishes it.

## Releases

From the hub's root, on an up-to-date `main`, after writing what changed under the changelog's
**Unreleased**:

```sh
scripts/release.mjs localix-loop <version> --push
```

It bumps the version in `package.json` and `.claude-plugin/plugin.json` together, turns
**Unreleased** into that version, runs the checks, commits, tags `localix-loop-v<version>` and pushes; the
tag's workflow publishes the GitHub release from the changelog. `--dry` shows what it would do.
