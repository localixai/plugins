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

## The acceptance is checked first

A test that fails a correct app measures nothing. Before any approach was measured, every check of every step passed against reference implementations written for it, and ran again to show it is stable. Where a check disagreed with its spec, the check was fixed, never the spec.

## Where the numbers are

The method, the chain and every result are in the repository's `bench/`: `bench/README.md`, and the results files the README's numbers come from.
