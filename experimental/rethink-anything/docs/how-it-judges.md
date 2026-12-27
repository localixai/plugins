# How the judge works

Claude proposes a version. A script with no model in it decides whether it is kept. This page says what
the script does, what it stops, and what it cannot see.

## One version

1. **Protected paths.** A version that changes one is refused.
2. **A clean build.** The version is checked out into a folder outside your repository and built there. What git
   ignores in your working tree, such as a cache, is not in it.
3. **Traps.** It first meets the inputs on which earlier versions answered wrong.
4. **The race.** The version and the best one so far run by turns, in both orders, each round on an input of its
   own. After 5, 10 and 20 rounds the judge asks whether the answer is clear.
5. **Right answers.** The original answers the first input. After that, two answers that are alike, byte for
   byte, need no third; when they differ, the original is asked who is right. With a check of yours, every
   answer goes through it.
6. **Limits.** Memory, time or quality outside a limit ends it, however good the score is. When the original
   itself is outside, a version inside comes first.

A version is kept when its likely gain, as a range at 99.5%, lies wholly above zero and is at least `minGain`.
"About the same" and "cannot tell" are both a no. A scenario that fell below the original by more than
`maxLoss` ends it too, and one that may have fallen, but not provably, keeps the judge from saying yes.

## Every run starts alike

Both sides of a race are built and run at the same path. Before each run the checkout is as its build left it, the
input is a fresh copy and the temporary folder is empty, so no run helps the next one. The right answer to an input
is not on the disk while a version works on it. Only the answers to traps are kept, in the search's own folder.

A run that fails is repeated once on the same input. The best version does not lose its place to a stumble of the
machine; a new version that fails now and then is not kept.

## Lines of design

A new design starts out worse than one that was tuned for hours. Against the best version alone it would
never live to its second try. So a design can have a line of its own. Its first version only has to be
right, the next ones better than the line's own best. When a line's best looks better than the champion,
the two race, and the proven winner leads. Lines are built side by side, each by a subagent in its own
worktree; the judge takes their versions one at a time.

## Wrong later

A version can win and be caught wrong on a later input. Then it loses its place, the newest version that
answers every trap right stands in for it, and the input becomes a trap.

## The end

The best version meets the original once more on new inputs, and that number goes into the report. The sum
of the steps is only an estimate, because each step that was kept was a little lucky on average. A version that
turns out wrong, worse or over a limit gives way to the one before it. When the last race cannot confirm any
gain, the original comes back, and the report says where the best version is. Then the rivals run on the same
inputs. The best known solution is the bar, so the report opens with it: above every rival, not proven above, or below, and then the
advice is to take the rival.

Only files that some version changed are written into your working tree. What you changed yourself in the
meantime stays, and an edit that has to give way is kept under a ref that the report names.

## What it does not see

- **Inputs no scenario makes.** The `skeptic` subagent looks for them, and your own tests still have to pass.
- **Costs nobody named.** A second language, more cores, battery. Put what matters into `limits`.
- **A trick outside the project.** It is not a sandbox. A program could leave a file elsewhere on the disk, in the
  home folder for instance, for its next run.
- **Another day.** The range is about these inputs, in these minutes, on this machine.
- **Gains under the noise.** They stay unproven even when they are real.
- **What is new.** "Better than the original" and "better than these rivals" are measured. Whether anybody
  has done it before is a question for the literature.

## What it keeps on your computer

Versions are git trees under `refs/rethink-anything/`. The journal, the report and the study are in
`.git/rethink-anything/`. Builds are in the temporary folder and go when a search ends. It never commits, never
touches your branch or index, and makes no network calls of its own. To remove everything it has kept:

```sh
git for-each-ref --format='delete %(refname)' refs/rethink-anything | git update-ref --stdin
rm -r .git/rethink-anything
```
