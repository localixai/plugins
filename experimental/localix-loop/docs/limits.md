# Limits

What localix-loop does not do, and what it costs.

## It takes longer per run

Every step is measured and every claim checked, and in a new project the examiner writes the tests before any code: a run takes longer and uses more tokens than one prompt doing the same work. What it saves is what comes after a run, the rounds of trying the result, finding what is off and asking for a fix. When a task is small enough that one prompt is reliably right the first time, there is little to save. Set the budget in the definition: iterations, minutes and turns without progress.

## It proves what the scorekeeper checks

A done is proven against the scorekeeper and the hidden checks, not against everything you might want. Behaviour nobody wrote a case for is not guaranteed by the loop. The examiner covers what the goal and the spec say; a spec that leaves something out leaves it out of the exam too.

## The scorekeeper decides

The loop is as good as its scorekeeper. A score that can be raised without reaching the goal will be. Make it count what matters, hard to fake, and add hidden checks on inputs it does not use.

## Timing scores

A time measured on a busy machine moves as much as any change does. For a timed score, use `score.runs` (the median of several runs) and `score.minDelta`, and run the loop on a quiet machine.

## Platforms

It needs Node.js 20 or newer and git. It is tested on macOS, and its core on Linux too; the hooks are plain Node and should run wherever Claude Code does.
