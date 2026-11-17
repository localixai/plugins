# Limits

What localix-loop does not do, and when it is not worth its cost.

## Work with a ceiling

When done is every test passing and the model can get there in one session, a loop adds nothing to the result: on the bench every way passed every task with a ceiling. What it adds there is that done means the score says so, protected tests stay as they were, and hidden checks pass.

## Cost

A loop keeps going where a session would stop, and that costs: on the bench's open-ended tasks a run took 26 to 56 minutes and $3.35 to $7.78, four to eight times what the other ways spent. Set the budget in the definition: iterations, minutes and turns without progress.

## The scorekeeper decides

The loop is as good as its scorekeeper. A score that can be raised without reaching the goal will be. Make it count what matters, hard to fake, and add hidden checks on inputs it does not use.

## Timing scores

A time measured on a busy machine moves as much as any change does. For a timed score, use `score.runs` (the median of several runs) and `score.minDelta`, and run the loop on a quiet machine.

## Platforms

It needs Node.js 20 or newer and git. It is tested on macOS; the hooks are plain Node and should run wherever Claude Code does.
