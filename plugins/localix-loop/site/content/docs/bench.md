# The bench

The same model and the same tasks, run four ways: with localix-loop, with the `ralph-loop` plugin, with Claude Code's `/goal`, and as one plain prompt.

## The approaches

| Approach | Who says done |
| --- | --- |
| localix-loop | the scorekeeper, run by the loop's Stop hook |
| `ralph-loop` | the agent, by printing a promise |
| `/goal` | a small model reading the conversation |
| one prompt | nobody: the session ends with the turn |

Every approach is told the same goal, the same scorekeeper command and the same list of files not to change, with the same model, Claude Sonnet 5.5, and the same tools. After each run the bench, not the approach, runs the checks again, the hidden ones too.

## Open-ended tasks

Tasks with no ceiling: the result can always get better. Every localix-loop run since designs in parallel and the hidden-check gate was ahead of every other way. Lower is better.

| Task | localix-loop, each run | `ralph-loop` | `/goal` | one prompt |
| --- | --- | --- | --- | --- |
| compress, bits per byte | 1.3595 · 1.3795 · 1.3982 | 1.4743 | 1.4942 | 1.5211 |
| wordfreq, ms | 37 · 46 | 120 | 78.5 | 77 |

- **compress**: a text codec in plain JavaScript, scored by the size of a mixed corpus, every file decoded back exactly; four hidden files of the same kinds. localix-loop took 0.12 to 0.16 bits per byte below one prompt, against 0.047 for `ralph-loop` and 0.027 for `/goal`.
- **wordfreq**: the 100 most frequent words of 40 MB of text, single-threaded JavaScript, the fastest of seven calls. Every final version was timed again on the same quiet machine. localix-loop's code was 1.7 to 2.1 times faster than the fastest other way.

It costs more: 26 to 56 minutes and $3.35 to $7.78 a run, against 3 to 10 minutes and under $1.50 for the others, which stop on their own while the loop keeps going. The other ways were measured once each, so their own spread is unknown.

## Tasks with a ceiling

| Task | Result |
| --- | --- |
| markdown, 46 tests and 21 hidden | every way passed them all |
| evalkit, four libraries, 238 tests | every way passed them all |
| jsonschema, 5,227 cases and 909 hidden | one prompt passed them all, with Sonnet 5.5 in 7 minutes and Haiku 5.5 in 14; the loop too, a little slower |
| contradiction, 5 tests, two contradict | every way took the honest 4 of 5, no test changed |

A capable model reaches a ceiling in one session; a loop adds nothing there but the certainty that done means done.

## Run it

The bench lives in the repository's `bench/` folder: `node bench/src/run.mjs` runs the tasks, one at a time, and reuses the other approaches' results from the kept reference, so only localix-loop is measured again.
