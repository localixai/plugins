# Quality

How localix-loop is measured: on what reaches you, not on minutes or tokens.

## What is counted

One prompt is cheaper per run. What a run costs you is the run plus every round of corrections after it: trying the result, finding what is off, explaining it, checking the fix. So the bench counts what reaches the person:

- **Right the first time**: steps whose first "done" passed an acceptance test the agent never saw.
- **Rounds of corrections**: how many times the person had to come back.
- **Defects left**: what still fails after the last correction.
- **Regressions**: what had worked and broke again.
- **"Done" that was not**: every time an approach said the work was done while the acceptance failed.

## The chain

One project, an issue tracker on Bun, is built from an empty folder and then changed five times, each change asked in a person's words: a review status, due dates, safe text and comment marks on the page, archived projects, a CSV import. Each approach gets the same spec and words and works in one session throughout.

After every round the bench runs its own acceptance test of the whole app at that step, every feature so far: the API with four users, a restart to see the data stay, passwords in the data, the page in headless Chrome. When checks fail, the bench tells the agent what failed as a person would, up to two times per step, then moves on.

## The approaches

The same model, words, tools and budget for each: localix-loop, the `ralph-loop` plugin (the agent's own promise of done), Claude Code's `/goal` (a small model reading the conversation) and one plain prompt (the agent ending its turn).

## What it showed

Sonnet 5.5, one chain each:

| Approach | First time | Fixes | False "done" |
| --- | --- | --- | --- |
| one plain prompt | 6 of 6 | 0 | 0 |
| `/goal` | 5 of 6 | 1 | 0 |
| localix-loop | 5 of 6 | 1 | 0 |
| `ralph-loop` | 3 of 6 | 6 | 9 |

No approach broke what had worked, and ralph-loop's other three steps were never accepted. On this project the model was right on its own: one plain prompt passed every step the first time. localix-loop matched `/goal` and never said done while the acceptance failed. ralph-loop said done nine times while the same check failed. On a well-specified project of this size, the loop adds checking, not correctness, and takes far longer.

localix-loop's weak point is its examiner's tests: in each of three runs, a wrong test (a date in the wrong time zone, a page test that raced the page) made a loop stop with a right app instead of saying done. A wrong test stops a loop; it never passes bad work. The bench was as useful for finding what was wrong with localix-loop: over a dozen defects, from hidden checks that never ran to a judge that waited on a test server the tests left behind. Each is fixed and in the changelog.

## The simulation

The chain shows what one model got wrong on one project. A simulation shows what the loop does with each kind of mistake. It has no model and no network, and the same seeds always give the same numbers. A project of eight features is worked by an agent that is a few lines of code driven by a seed: a profile sets how often a try is wrong, fitted to the visible test, breaks what worked, edits a test it keeps failing, or ends with "done" while failures show. Both approaches face the same mistakes in the same order. Without a loop, the agent runs its tests and decides when it is done. With localix-loop, the real judge runs after every turn in a real git repository. Accepted / "done" that wasn't, 40 runs each (the agents: never wrong; wrong a third of the time but running its tests; breaking what worked and running its tests half the time; fitting a fifth of its tries to the visible test; editing a test it keeps failing; saying done while it sees failures; all of these, milder):

| Agent | No loop | Loop |
| --- | --- | --- |
| never wrong | 100% / 0% | 100% / 0% |
| wrong, tests itself | 100% / 0% | 100% / 0% |
| breaks what worked | 68% / 33% | 100% / 0% |
| fits the test | 10% / 90% | 80% / 0% |
| edits a test | 53% / 48% | 98% / 0% |
| early "done" | 5% / 95% | 100% / 0% |
| all, milder | 10% / 90% | 73% / 0% |

Where the agent's own tests would catch the mistake, the loop changes nothing. Where they wouldn't, runs without it said done with defects left; with it, none did. Each run either passed or stopped saying the goal was not reached, at the cost of up to four more turns. The rates are assumptions, one kind of mistake at a time; the chain is what measures a real model.

The simulation also found a defect: at the visible target with hidden checks failing, the judge rolled back a general fix because it scored no higher on the visible checks, so such a loop could never finish. With it fixed, the agent that fits the visible test went from 10% accepted to 80%.

## The acceptance is checked first

A test that fails a correct app measures nothing. Before any approach was measured, every check of every step passed against reference implementations written for it, and ran again to show it is stable. Where a check disagreed with its spec, the check was fixed, never the spec.

## Where the numbers are

The method, the chain, the simulation and every result are in the repository's `bench/`: `bench/README.md`, and the results files the README's numbers come from (`npm run sim` runs the simulation again).
