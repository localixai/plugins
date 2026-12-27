---
name: start
description: Redesign a system and prove the result - study what limits it, then build version after version on every level, from a new algorithm to a part in another language or code that adapts while it runs, each judged by the original's answers, by limits on memory, time and quality, and beside the best known tools. For models, engines, compilers, codecs, servers, kernels, queries, or a method that does not exist yet.
argument-hint: "[what should be better, and how much]"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs" *)
---

# Start a search

In Codex, read [codex.md](../codex.md) first: where the scripts are, and what is done another way.

The person wants: $ARGUMENTS

You design versions, and a judge that is not a model decides. It builds each version in a clean
checkout, asks whether its answers are right on inputs nobody has seen, holds it to the limits, races
it by turns against the best so far, and keeps it only on proof. Nothing you say changes a verdict.

`rethink` below stands for `node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs"`, from the repository's root and
alone in its call, so that this skill's permission covers it. **`start`, `try` and `finish` run the system
dozens of times: give each a timeout of 600000 ms**, or run it in the background when `start` says that a try
needs more.

## 1. Study first

`rethink study` prints an earlier study of this repository. When there is none, or the system has
changed, do one now with the `rethink-anything:study` skill. Leave out its last step, the answer to the
person: step 3 here takes its place. Do not skip the study because the answer looks obvious: the usual failure
is a week of work on a part that was not the limit.

## 2. Write `.rethink.json` at the repository's root

```json
{
  "goal": "Search answers in a tenth of the time",
  "build": "sh build.sh",
  "caches": ["target", "node_modules"],
  "scenarios": [
    { "name": "typing", "prepare": "node bench/make.mjs {seed} $RETHINK_INPUT", "run": "node bench/drive.mjs $RETHINK_INPUT" },
    { "name": "import", "run": "node bench/import.mjs {seed} 50000", "weight": 2 }
  ],
  "score": { "line": "p99", "better": "lower" },
  "limits": { "memory": { "atMostTimes": 1.2 } },
  "protect": ["bench"],
  "budget": { "tries": 40, "minutes": 240, "dry": 12 }
}
```

- **scenarios**: two to six, unlike each other: small and big, typical and worst. Each prints its whole
  answer or leaves it in files in `$RETHINK_OUT`: what it does not show is not checked, and a version
  that breaks it would win. `{seed}` is a new number in every round of a race; use it wherever the input can be
  made. `prepare` makes the input into `$RETHINK_INPUT`, always by the original's code and for every round, so
  keep it short.
- **How big?** So big that the version you hope for still takes 100 ms. The study says how far down it can go;
  scenarios sized for the original are outgrown after two good ideas, and then only the start of the process is
  measured.
- **answer**: what is right. `"exact"` (the default): what the original prints. `{ "numbers": 1e-4 }`:
  numbers may be apart by that part. `{ "check": "<command>" }`: any answer with the right property; it
  reads `$RETHINK_GOT`, `$RETHINK_WANT` and `$RETHINK_INPUT` and exits 0 when the answer holds. Ask the
  person before you allow any loss.
- **score**: `"time"` (the default), `"memory"` and `"cpu"` (the work of all cores together, in milliseconds) are measured by
  the judge. Any other is a line the
  program prints, `p99: 12.5`. Keep the code that measures in a file under `protect`.
- **limits**: what a better score may not be paid with: `atMost` and `atLeast` in the measure's own unit
  (milliseconds, bytes), `atMostTimes` and `atLeastTimes` against the original. A score of time is easily bought with more
  cores and more memory: when the person cares, limit `cpu` and `memory`. To use less, make one of them the score and limit the time.
- **build** should call a script or a build file that versions may change. Then a version can bring
  another language, generated code or other flags.
- **run** is the contract that stays. When a version might replace the program itself, let it call a small
  script that versions may change, `sh run.sh {seed}`, or a protected driver that talks to whatever is behind a
  port. When people type the command themselves, use theirs: its start is part of what they wait for.
- **rivals**: the best known tools on the same inputs, `{ "name": "xz -9e", "run": "..." }`, with
  `{scenario}` for the scenario's name. They are the bar. Name the best one there is, at its strongest settings,
  whenever one can run here: without it the report can only say "better than before". It is often named in a comment under
  a weaker one, or is a general tool, such as a database, that does the job in one line.
- **caches** are build folders kept between versions. **share** are ignored folders too big to copy (a
  model, a data set), linked in. **protect** is what no version may change: the benches, the inputs, the
  stopwatch. **target** stops the search at so many times the original.

[measuring.md](measuring.md) has a recipe for each kind of system and the mistakes that make a judge
lie. Read it, unless the system is one plain command. For a method that does not exist yet, read
[inventing.md](inventing.md) too.

## 3. Open the search

Show the person what limits the system, the two or three designs you would build first, the scenarios,
what counts as right, and the limits. Ask before you start, unless they told you to go ahead or nobody
can answer; ask in any case before a new language or dependency enters their project. Then `rethink
start`. It freezes the code as it is now, uncommitted changes included, and races it against itself.
Fix whatever it complains about: a search that cannot measure is worth nothing.

## 4. Search

For each idea change the code, then `rethink try "<level>: <what you did>"`, the level being question,
algorithm, data, system, runtime, hardware or constants. Read the verdict and go on. `rethink back`
returns the files to the best version.

1. **Go where the room is.** The study says on which level the most can be won. Go there first, not to
   the level you know best. Constants come last, and by a sweep in a script of your own: bring only the
   winner to the judge.
2. **One idea per try**, so that a verdict teaches something. Two that only work together are one.
3. **Say what you expect before you try**, and by which arithmetic. When the verdict is far from it, find
   out why before the next idea. `rethink learned "<fact>"` keeps what you found for later turns and for
   the report.
4. **Give a new design a line of its own.** It starts out worse than a design that was tuned, and against
   the champion it would never live to its second version. `rethink line <name>` starts one from the
   champion, `rethink line <name> original` from the beginning. Its first version only has to be right,
   the next ones better than the line's own best. Once proven better than the champion, it leads. Use a
   line for every real alternative: another algorithm, a part in another language, the GPU.
5. **Build lines side by side** when there are several: one `builder` subagent each, all in one message,
   with the line's name, the core idea, what limits the system and a number of tries. The judge takes
   their versions one at a time. Measure nothing heavy yourself meanwhile.
   When they are done, `rethink line <the champion's line>` brings the best version into your own tree.
6. **Count again after every kept version.** What limits the system has moved.
7. **Leave dead ends**, unless what killed them has changed. `rethink status` lists them, and the levels
   nobody has tried.

An input that broke a version becomes a trap that every later version meets first. When the champion
itself is caught on a new input, it loses its place to the last version that was right.

Never fit a version to the bench: no case for its sizes, no remembered answer, no skipped work that the
output does not show.

When you end a turn with the search open, you are given the standing and go on. Work through the budget
without asking whether to continue.

## 5. Make it simple again

Gains are often paid for with code nobody wants to keep. When ideas run out, take apart what was kept:
remove each trick whose gain a later one has swallowed, and prove it with `rethink try --simpler
"<level>: <what went>"`. It is kept when it is shorter, nothing speaks for a loss, and a large one is ruled out.

Then have the `skeptic` subagent review the champion. Mend what it proves and
bring that to the judge with `rethink try --fix "<level>: <what was wrong>"`: a repair has to be right, and is
turned down only for a proven loss. Leave a try or two of the budget for it. Never
mend after `finish`: what you hand over has to be the version that ran in the last race. Then look at the levels `rethink
status` names as never tried, once more, before you stop.

## 6. Finish

`rethink finish "<why you stop>"`. The champion meets the original once more on new inputs, and then the
rivals. Those are the numbers to give; the running estimate is not. A champion that does not hold there gives
way to an earlier version. Tell the person:

- how much better, for each scenario, and on which level the gain was made;
- where it stands to the best known one. When the report says "below", advise them to take that one, or a part of it:
  what you hand over is never worse than what they could have had;
- what it costs: memory, processor time, code, a language, who can maintain it;
- what was learned about the system, and what was not checked.

Then show it: the `rethink-anything:show` skill makes a page of the result, with a drawing of how the new design
works, and opens it in the browser.

When builders worked, remove what they leave in the project, their worktrees under `.claude/worktrees/` and the branches of those
(`git worktree remove --force <path>`, `git branch -D <its branch>`), and only theirs: every judged version is kept by the judge.

Say "new" of a method only after the `scout` has looked for it under other names and found nothing, and
say where it looked. The working tree holds the champion, uncommitted: run the project's own tests on it
before you call it done. `.rethink.json` and the bench are new files in their project: say that the next search
can start from them, and let the person keep or delete them.
