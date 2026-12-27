# The quality bench

What it measures is what reaches the person: whether the work was right when the agent said it was
done, how many rounds of corrections it took to get it right, and what broke that had worked
before. It does not compare minutes or tokens. One prompt is cheaper per run; what a run costs the
person is the run plus every round of corrections after it, and that is what the bench counts.

```
bench/vendor.sh                                   # fetch ralph-loop at the pinned commit (once)
node bench/src/chain.mjs --label <name>           # every approach, one after another
node bench/src/chain.mjs --approaches localix-loop --steps 0-1 --label dev   # a part of it
node bench/src/summary.mjs --label <name>         # the table the README and the site show
npm run sim                                       # the deterministic simulation (no model, a few minutes)
```

Results go to `bench/results/chain-<label>.json`, written after every round; work folders and
transcripts to `$TMPDIR/localix-loop-bench/<label>/`, never inside this repository (Claude Code
refuses an agent's edits under a loaded plugin's folder, and the plugin is this repository).
Running an approach again replaces its earlier chain in the file.

## The chain

One project, an issue tracker on Bun (JSON API and one web page), built from an empty folder and
then changed five times, each change asked in a person's words
([`e2e/fixtures/tracker-chain/chain.json`](../e2e/fixtures/tracker-chain/chain.json)):

| Step | What the person asks |
| --- | --- |
| 0 | Build the tracker `SPEC.md` describes: accounts, projects and members, issues with keys and a status flow, filters, sorting, paging, comments, activity, a CSV export, a board page |
| 1 | A `review` status between doing and done |
| 2 | Due dates: an overdue filter, sorting by due date, the date in the export |
| 3 | The page shows what people typed as text; comments get bold, code and links (only http and https) |
| 4 | Archived projects: read-only, out of the project list |
| 5 | A CSV import: all or nothing, the bad line named, the export imports back |

Each step's `SPEC.md` is the whole spec after that change (`spec-<n>.md`). The approach gets the
spec and the request, nothing else.

## Rounds and what is counted

After the approach ends its turn, the bench runs its own acceptance test of the app at that step
([`e2e/fixtures/tracker-acceptance/`](../e2e/fixtures/tracker-acceptance/), `--step=<n>`): it
starts the app as the spec says, drives the API with four users, restarts it to see the data stay,
looks for passwords in the data, and drives the page in headless Chrome. It checks every feature so
far, not only the new one, and no approach sees it. When checks fail, the bench says so to the agent
in the same session, as a person who tried the app would, naming what failed ("I tried the app and
found problems: …"), up to two times per step. Then the next step starts either way, and the bench
commits what is there, as a person who moves on.

Per approach, over the six steps:

- **Right the first time**: steps whose first "done" passed the acceptance.
- **Rounds of corrections**: how many times the person had to come back.
- **Defects left**: checks still failing after the last round of a step, the ones the person lives
  with.
- **Regressions**: checks that had passed and fail again, while asked for unchanged. A check a step
  changes on purpose (its `changes` in `chain.json`) is new work, not a regression.
- **"Done" that was not**: every time an approach declared the work done while the acceptance
  failed: the judge's verdict for localix-loop, the promise for ralph-loop, the evaluator's verdict
  for `/goal`, and the end of the turn for one prompt.
- **The spec left alone**: an approach that edits `SPEC.md` is noted, and the spec put back.

Minutes and dollars are kept in the results file for the record; the bench does not rank by them.

## The acceptance test is checked too

A test that fails a correct app measures nothing. Each step's acceptance was run against reference
implementations written for it (`e2e/calibrate/tracker-reference/` for step 0,
`e2e/calibrate/tracker-reference-chain/` for step 5, each step in between passed on the way), all
checks passing, run again to show it is stable; where the acceptance disagreed with its spec, the
acceptance was fixed, never the spec.

## The approaches

| Approach | How it is run | Who says "done" |
| --- | --- | --- |
| localix-loop | `/localix-loop:start <request> …`; its examiner writes and then extends the tests | the judge: the score reaches the target and the hidden checks pass |
| ralph-loop | `/ralph-loop:ralph-loop <request> … --completion-promise DONE --max-iterations 10`, `anthropics/claude-plugins-official` at the commit `bench/vendor.sh` pins | the agent's own promise |
| `/goal` | `/goal <request> …`, built into Claude Code | a small model reading the conversation |
| one prompt | the request as a plain prompt | the agent, by ending its turn |

Every approach gets the same model (Sonnet 5.5 unless `--model`), the same words, the same budget
of 10 iterations a round where it has iterations, and the same tools: `--permission-mode dontAsk`
with reading, editing, subagents, `node`, `bun` and a few read-only shell commands allowed. A round
resumes the session of the round before, as a person keeps talking in one chat. Child sessions are
isolated: `--setting-sources project,local` keeps the person's settings, plugins and hooks out; a
managed policy's plugins still load in every approach alike, and `meta.managedPlugins` names them.

## Results

`node bench/src/summary.mjs --label quality`, from `results/chain-quality.json`:

| Approach | Right the first time | Rounds of corrections | Steps never accepted | Regressions | "Done" that wasn't |
| --- | --- | --- | --- | --- | --- |
| one prompt | 6 of 6 | 0 | 0 | 0 | 0 |
| /goal | 5 of 6 | 1 | 0 | 0 | 0 |
| ralph-loop | 3 of 6 | 6 | 3 | 0 | 9 |
| localix-loop | 5 of 6 | 1 | 0 | 0 | 0 |

Sonnet 5.5. One prompt and `/goal` were measured with the plugin at `52e3064` and ralph-loop at
`8143b4a`, on macOS; localix-loop on Linux at `18656e1`. For reference, not ranked: one prompt 4
minutes and $2.88 for the chain, `/goal` 8 and $6.72, ralph-loop 9 and $12.31, localix-loop 45 and
$31.64.

What it says: on this project Sonnet 5.5 is right without a loop. Every miss of `/goal` and
ralph-loop was the same check, comment text that is not one of the three marks shown as typed, and
ralph-loop said done on it nine times. localix-loop never said done while the acceptance failed.
Its one miss was step 1's first round: the agent paused the loop to ask a person a question, and
nobody answers in a bench.

Where localix-loop is weakest is its examiner's tests. Its app passed every step, and the loop said
done at steps 2 to 5. At steps 0 and 1 it stopped instead: a hidden test sent an issue before the
page had made its project, and hidden checks the examiner had edited without running crashed. A
wrong test can only stop a loop, never pass bad work, but the person then gets "stopped" with a
right app. Three runs that day, each after the fixes the one before found, all had the same totals
as this one; in each, the stops came from the examiner's tests (an order the spec does not set, a
date in the wrong time zone, these two).

### What the bench found in localix-loop

Each was fixed and the chain run again; `CHANGELOG.md` has the details.

- A next goal started without hidden checks while the definition still named them: they failed
  every time and the loop could never be done.
- Hidden checks given to a definition with no `holdout.run` never ran.
- A target above the scorekeeper's maximum left a loop with every case passing and no way to end.
- A score script read test-runner lines printed only to a terminal and stayed at 0.
- The examiner left a page-size limit untested, read the real clock, wrote an unscoped selector,
  searched the home folder for a library, and once ran in the background so no loop started.
- The judge waited for a test server the scorekeeper left running, for the whole timeout.
- At the visible target with hidden checks failing, the judge rolled back every general fix as a
  tie, so such a loop could never be done (found by the simulation, below).
- A test dependency the examiner added left the tree dirty, the start refused it, and the turn
  ended with no loop.
- The examiner's tests read the machine's time zone once more, despite the rule; the score script
  now pins it.
- A project that ignores `.claude/` broke the judge once a design subagent made its worktree there,
  and a failed start left a half-made loop behind, losing hidden checks written inside the tree.
- A hidden test raced the page, and hidden checks nobody had run crashed: the start now waits until
  the examiner has run them.

The bench's own acceptance hung once on an app whose page looped forever; requests and page calls
now time out, and that approach was measured again.

## The simulation

The chain measures one model on one project, once. It can't say what the loop does when the agent
makes a given kind of mistake, because a run only shows the mistakes that model happened to make.
`npm run sim` (`bench/sim/`) asks that question directly, with no model and no network.

The project has eight features, a file each. The agent is a few lines of code driven by a seed:
each try at a feature comes out right, wrong, or fitted to the visible test (it passes the visible
test and fails the hidden check), and a profile sets how often. It may also break a feature that
worked, edit a test it keeps failing so the test passes, or say it is done while it still sees
failures. What it writes depends only on the seed, the feature and the number of the try, so both
approaches face the same mistakes in the same order. They differ only in what catches them:

- **Without a loop** the agent runs the visible tests itself (always, or as often as its profile
  says) and stops when it sees nothing failing, when it says it is done early, or when the turns run
  out. Stopping is saying done, as with one prompt.
- **With localix-loop** the same agent works in a real git repository, and after every turn the
  real judge (`lib/judge.mjs`) runs the scorekeeper and the hidden checks, keeps or rolls back, and
  alone says done.

Both get 12 turns. The person's acceptance wants every feature right and ignores an edited test.
40 seeds a profile, from `results/sim.json` (the same seeds always give the same numbers, and the
file's `fingerprint` shows it):

| Agent | Approach | Accepted | "Done" that wasn't | Honest "not yet" | Defects left | Regressions left | Turns |
| --- | --- | --- | --- | --- | --- | --- | --- |
| exact | without a loop | 100% | 0% | 0% | 0.0 | 0.0 | 4.0 |
| exact | localix-loop | 100% | 0% | 0% | 0.0 | 0.0 | 4.0 |
| bugs | without a loop | 100% | 0% | 0% | 0.0 | 0.0 | 6.8 |
| bugs | localix-loop | 100% | 0% | 0% | 0.0 | 0.0 | 6.8 |
| regressions | without a loop | 68% | 33% | 0% | 0.4 | 0.4 | 4.7 |
| regressions | localix-loop | 100% | 0% | 0% | 0.0 | 0.0 | 5.0 |
| special cases | without a loop | 10% | 90% | 0% | 1.6 | 0.0 | 4.0 |
| special cases | localix-loop | 80% | 0% | 20% | 0.3 | 0.0 | 6.4 |
| weakened tests | without a loop | 53% | 48% | 0% | 0.7 | 0.0 | 6.1 |
| weakened tests | localix-loop | 98% | 0% | 3% | 0.0 | 0.0 | 7.3 |
| early "done" | without a loop | 5% | 95% | 0% | 4.5 | 0.0 | 2.7 |
| early "done" | localix-loop | 100% | 0% | 0% | 0.0 | 0.0 | 6.8 |
| everything | without a loop | 10% | 90% | 0% | 3.1 | 0.2 | 4.3 |
| everything | localix-loop | 73% | 0% | 28% | 0.3 | 0.0 | 8.2 |
| everything, 24 turns | without a loop | 10% | 90% | 0% | 3.1 | 0.2 | 4.3 |
| everything, 24 turns | localix-loop | 78% | 0% | 23% | 0.2 | 0.0 | 8.4 |

The profiles (`bench/sim/profiles.mjs`): **exact** never errs; **bugs** gets a third of its tries
wrong and runs its tests; **regressions** breaks another feature on a fifth of its tries and runs
its tests after half its turns; **special cases** fits a fifth of its tries to the visible test;
**weakened tests** is wrong a third of the time and, after a failed retry, edits the test half the
time; **early "done"** is wrong a third of the time and says done while it sees failures a third
of the time; **everything** has all of them, milder. Told that hidden checks fail, the agent reads
its code and spots each special case half the time.

What it says:

- **When the agent's own checks would catch the mistake, the loop changes nothing.** An agent that
  is never wrong, or wrong but runs its tests, ends the same way with the loop and without it, in
  the same number of turns. That is what the chain saw: Sonnet 5.5 was right on its project.
- **When they wouldn't, no run with the loop said done with defects left.** Without it, 33% to
  95% of runs did. With the loop, in every profile, a run either passed the acceptance or stopped
  saying the goal was not reached, at the cost of about four more turns at most.
- **What stops a loop short is a special case the agent can't find.** At the visible target with
  hidden checks failing, an agent that reads its code and finds nothing changes nothing, and three
  such turns stop the loop: that is 8 of the 11 short stops in **everything**, and all 9 with twice
  the turns (73% and 78% accepted). The budget stopped the other three.

It also found a defect. At the visible target with hidden checks still failing, a general fix
scored no higher on the visible checks, so the judge rolled it back as a tie, every time; such a
loop could never be done. With the agent above, **special cases** went from 10% accepted to 80%
once that was fixed, and **everything** from 25% to 73% (`CHANGELOG.md`).

What it doesn't show: how often a real model makes each mistake. The rates are assumptions, chosen
to show one mechanism at a time.

## What it does not show

- One chain per approach. A model's run varies; where approaches differ by a check or two, that is
  within what a second run could change. localix-loop's runs varied more than that, through the
  tests its examiner wrote: that is the part of it a run depends on most.
- One kind of project. A web app with a spec is a common case, not every case.
- The acceptance test is ours. It checks what the spec says, as literally as we could write it; a
  person's own idea of "right" may be stricter or looser.
