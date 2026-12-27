# AGENTS.md: localix-loop

A Claude Code plugin: an agent loop in which a deterministic judge, not the agent, runs the
scorekeeper and keeps or rolls back each change. Read `README.md` for what it does; this file is
how it is built and the rules for changing it.

## Layout

| Path | What it is |
| --- | --- |
| `lib/` | The core, plain Node ES modules with no dependencies. Everything that decides lives here |
| `lib/judge.mjs` | One iteration: protected paths, the scorekeeper, keep or roll back, stop conditions |
| `lib/lifecycle.mjs` | Start (baseline), stop, resume, status |
| `lib/git.mjs` | Tree snapshots through a temporary index, restore, refs. Never commits |
| `lib/guard.mjs` | The PreToolUse decision: protected paths, git takeovers, hidden checks, the read-only checker |
| `lib/score.mjs` | Running the scorekeeper, parsing, comparing, excerpts |
| `lib/state.mjs`, `lib/persist.mjs` | The loop's files under `<git common dir>/localix-loop/` |
| `lib/text.mjs` | The brief, `NOTES.md`, `REPORT.md` |
| `scripts/` | Entry points: `gate` (the PreToolUse hook, a shell script that starts `guard.mjs` where a loop runs), `stop.mjs`, `session.mjs` (hooks), `loop.mjs` (the skills' command) |
| `hooks/hooks.json` | The three command hooks and the mod module |
| `hooks/ui.tsx`, `types/index.d.ts` | The mod: status line, the panel on request, a notification at the end. Draws only |
| `skills/`, `agents/` | `/localix-loop:start`, `status`, `stop`, `resume`; the read-only `checker` and the `examiner`, who writes and extends the scorekeeper |
| `docs/` | The docs, a page a file; the hub's site draws them on localix.ai/plugins/docs/localix-loop |
| `assets/` | The logo and the README's picture |
| `test/` | The core's tests (`node --test`), on throwaway repositories |
| `test/mod/` | The mod's tests (`claude plugin test .`) |
| `e2e/` | Fixtures and `run.sh`: real runs with a model; the quality bench's project (`tracker`, `tracker-chain`, `tracker-acceptance`) and its calibrating references (`calibrate/`) |
| `bench/` | The quality bench (`src/chain.mjs`) and its results |
| `bench/sim/` | The deterministic simulation: one seeded agent with and without the real judge (`npm run sim`, results in `bench/results/sim.json`) |

## Rules

- **L1 The judge decides; the agent proposes.** Nothing the agent writes or says may end a loop as
  done, change the score, or change what is protected. A new feature that lets the agent's output
  steer a verdict is redesigned, never added.
- **L2 Fail closed in the judge, open in the guard.** A judge that can't judge stops the loop. A
  guard that fails lets the call through, because the judge rolls back anything protected anyway,
  and a guard that blocked on its own failure would freeze every session.
- **L3 Silent without a loop.** Every hook exits with no output in a session that runs no active
  loop. The guard's hook runs on every tool call, so it stays cheap: `scripts/gate` starts neither
  Node nor git before it knows the session runs a loop.
- **L4 Never commit, never touch the person's index.** Snapshots go through a temporary index;
  refs live under `refs/localix-loop/`. Signing and pre-commit hooks stay the person's.
- **L5 The mod only draws, and quietly.** It reads `ui.json` when the loop's script ran, on the
  next `tool.call` and on `turn.complete` (one `stat` each), never on a timer. No decision lives in
  it; the core works without it. Nothing opens or pops up over the chat on its own: the status line
  shows the loop, the panel opens on `/localix-loop`, the end is a system notification. It does not
  hook `classic.Stop`: a built-in plugin seated above mods (`cc-plugin-sec-default`) passes that
  event on past them, and Claude Code then prints a notice in the chat every turn. A mod test
  (`claude plugin test`) has no plugin above it and cannot show this; check in a live session.
- **L6 State outside the working tree.** Everything under `<git common dir>/localix-loop/`, so no
  snapshot contains it.
- **L7 Text the agent reads stays short.** The brief is well under the 10,000-character cap on
  hook context. The scorekeeper's output reaches the agent only as an excerpt.

Shared conventions of the workspace hold too: no source file over 300 lines of working code,
English in code and docs, comments that say what and why.

## Checks

```
npm test && npm run test:mod && npm run validate
```

A defect gets a test first: reproduce it on a throwaway repository (`test/helpers.mjs`), see it fail,
then fix it. A new verdict of the judge comes with a test that shows the agent cannot fake it (L1).

After a change to the judge, the guard or the brief, `npm run sim` too (a few minutes, no model): its
results file is kept, and a change that lowers a profile's acceptance for the loop is a regression.

`npm run typecheck` type-checks the mod against the running Claude Code's API (it needs `tsc` and
the plugin-authoring types; see `scripts/typecheck.sh`). Run `e2e/run.sh <fixture>` after a change
to the judge, the guard or the brief: one fixture at a time, never several at once.

## The bench

`bench/` measures quality, not minutes or tokens: `node bench/src/chain.mjs` builds one project and
changes it five times with each approach, runs its own acceptance test after every round, and tells
the agent what failed as a person would (`bench/README.md` has the method). Results go to
`bench/results/chain-<label>.json`. Each approach's chain is measured once and kept; a change to the
plugin is judged by running localix-loop's chain again, never by re-running the others to look
better. Another approach is measured again only when the bench itself was at fault (say so in
`CHANGELOG.md`). Numbers in the README and the docs come from those files only, through
`node bench/src/summary.mjs`.

- **The acceptance test is calibrated, not trusted.** Every check of every step passed against a
  reference implementation (`e2e/calibrate/`) before any approach was measured. When a check
  disagrees with its spec, fix the check and say so in `CHANGELOG.md`; never bend the spec to it.
- **Work folders never go inside this repository.** Claude Code refuses an agent's edits under a
  loaded plugin's folder, and the plugin is this repository: a run there fails only for
  localix-loop and looks like the approach losing. They go to `$TMPDIR/localix-loop-bench/`.
- **Child sessions are isolated**: `--setting-sources project,local` keeps the person's settings,
  plugins and hooks out; a managed policy's plugins still load in every approach alike, and the
  results' `meta.managedPlugins` names them.
- **One run at a time.** A chain is hours of headless Claude Code and Chrome: never two at once.
