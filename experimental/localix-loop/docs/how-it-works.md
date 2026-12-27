# How it works

What happens in a turn, who decides what is kept, and how the loop keeps Claude from faking progress.

![One localix-loop run as a single line: the goal, the exam a separate agent writes, the changes kept or dropped by the score, three worktrees when progress stalls, the hidden checks, done](../assets/how-it-works.gif)

## The judge

Claude proposes; a Stop hook with no model in it decides. When Claude ends its turn, the judge snapshots the working tree, rejects a change to a protected path unscored, runs the scorekeeper itself, keeps the change only if the score beats the best so far, and rolls it back otherwise. Then it decides whether the loop goes on and writes the next brief. Nothing Claude says moves the score or ends the loop as done.

Kept versions are git tree snapshots under `refs/localix-loop/`, never commits, so signing and pre-commit hooks never stop an unattended run, and your index is never touched.

## A turn

Claude works toward the goal as far as it can in a turn, the way it would without a loop, but it measures with the loop's `check` command instead of running the scorekeeper itself. The check runs the scorekeeper for the loop and saves every version that beats the best at once, so nothing Claude tries afterwards can lose it. When the turn ends, worse files go back to the best saved version.

## The guard

A PreToolUse hook refuses edits to protected paths, the tests and the score script, as they are made, and git commands that would take over the loop's versions: commit, stash, reset, checkout, clean. If a protected change gets through anyway, the judge rolls it back unscored.

## Hidden checks

Optional checks Claude never sees, in a folder outside the repository. They run when the loop starts and on every version that beats the best. A version that passes fewer of them than the best did is rolled back as overfitting, and Claude is told the hidden checks dropped. The loop finishes only when they all pass, so fitting the visible tests, or learning from the scored files themselves, gains nothing.

## The brief

After every turn Claude gets a brief built so that each attempt starts from what the last ones learned: the iteration, the best score and the target; the verdict on the last change and the files it touched; what still fails at the best, or the scorekeeper's failing lines for a rolled-back attempt; the latest iterations and older ideas that were rolled back, so they are not tried again. An attempt identical to one already rolled back is rolled back again without running the scorekeeper.

## Designs in parallel

When the score stops moving, a turn with no change, turns without progress, or gains far below the best turn's, the brief asks for new designs from first principles. Claude names three core ideas that differ from the current design and from each other, and starts three subagents at once, each in its own git worktree, each writing the strongest solution it can from scratch and measuring it. The best is brought back and measured with the check, which keeps it only if it wins. A losing design costs nothing.

## Two subagents

The `examiner` writes the scorekeeper when nothing measures the goal yet: tests from the goal or the spec, a score script and hidden checks, before any code exists, and it shows that the tests fail first. In a project that ran a loop before, it extends that scorekeeper instead, keeping the old cases. It never writes the implementation, and the agent that writes the code never writes its own tests.

The `checker` reviews a change before Claude ends its turn. It can read and run commands, but every write it tries is refused.

## Tags Claude can use

- `<loop-note>what changed and why</loop-note>` ends every reply; the journal keeps it.
- `<loop-draft>what is left</loop-draft>` keeps a change too big for one turn unscored, up to three turns in a row. The next scored turn keeps the whole draft only if it beats the best.
- `<loop-human>question</loop-human>` pauses the loop for a decision only you should make.
- `<loop-stuck>why</loop-stuck>` says the goal can't be reached as stated. The first time, the loop asks for a new design and every point Claude can honestly take; said again with no progress between, it stops with the best version.

## Long runs

For work that takes hours, one session fills its context and compacts it. Run the loop from a terminal instead: `node <plugin folder>/scripts/drive.mjs` starts each turn as a new `claude -p` session, with nothing in context but the brief and the notes the loop writes from its journal. See [commands](commands.md#long-runs).
