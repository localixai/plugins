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
| localix-loop | 5 of 6 | 1 | 0 | 0 | 1 |
| ralph-loop | 3 of 6 | 6 | 3 | 0 | 9 |

Sonnet 5.5. One prompt and `/goal` were measured with the plugin at `52e3064`, ralph-loop and
localix-loop at `8143b4a`; each run's own version is in its `measured`. One localix-loop round ran
out of time (a judge waiting on a test server the scorekeeper left behind, fixed since); its app
still passed. For reference, not ranked: one prompt 4 minutes and $2.88 for the chain, `/goal` 8
and $6.72, ralph-loop 9 and $12.31, localix-loop 152 and $15.96.

What it says: on this project Sonnet 5.5 is right without a loop. Every miss of `/goal` and
ralph-loop was the same check, comment text that is not one of the three marks shown as typed, and
ralph-loop said done on it nine times. localix-loop's one miss was an unknown path under `/api/`
answering 401 where the spec says 404, a rule its examiner left untested.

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

The bench's own acceptance hung once on an app whose page looped forever; requests and page calls
now time out, and that approach was measured again.

## What it does not show

- One chain per approach. A model's run varies; where approaches differ by a check or two, that is
  within what a second run could change. localix-loop's runs varied more than that, through the
  tests its examiner wrote: that is the part of it a run depends on most.
- One kind of project. A web app with a spec is a common case, not every case.
- The acceptance test is ours. It checks what the spec says, as literally as we could write it; a
  person's own idea of "right" may be stricter or looser.
