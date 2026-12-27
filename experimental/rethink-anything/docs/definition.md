# The definition file

`.rethink.json` at the repository's root says what is run, which answers are right, what counts as better,
what it may not cost, and when to stop. Claude writes it and shows it to you before it starts. A search
keeps its own copy, so a later edit changes nothing. A field the judge does not know is refused, so a
misspelt limit cannot go unnoticed.

```json
{
  "goal": "Search answers in a tenth of the time",
  "build": "sh build.sh",
  "scenarios": [
    {
      "name": "typing",
      "prepare": "node bench/make.mjs {seed} $RETHINK_INPUT",
      "run": "node bench/drive.mjs $RETHINK_INPUT"
    }
  ],
  "score": { "line": "p99", "better": "lower" },
  "limits": { "memory": { "atMostTimes": 1.2 } },
  "protect": ["bench"]
}
```

## What is run

| Field | Default | What it says |
| --- | --- | --- |
| `goal` | required | One sentence, shown to Claude and in the report |
| `scenarios` | required | What is run: `name`, `run`, and if needed `prepare` and `weight` (1) |
| `build` | none | The command that builds a version in a clean checkout. Let it call a script that versions may change: then a version can bring another language |
| `caches` | none | Build folders kept between versions, so that builds are incremental |
| `share` | none | Ignored folders too big to copy, such as a model, linked into each checkout |
| `protect` | none | Paths no version may change: the bench, the inputs, the stopwatch. The definition protects itself |
| `timeoutSec` | 120 | The longest a run may take |
| `buildTimeoutSec` | 1200 | The longest a build may take |

`{seed}` in `run` and `prepare` is a new number in every round of a race, `{scenario}` the scenario's name.
`prepare` makes an input in the folder `$RETHINK_INPUT`, for every round and always by the original's code. A
program may leave files in `$RETHINK_OUT`: they are part of its answer, like everything it prints.

Every run starts alike: at the same path, from the checkout as its build left it, with a copy of the input and an
empty `$TMPDIR`. A scenario without `{seed}` has one input for all rounds, and there a version may not change the
files of its own build either: it could remember.

## Which answers are right

| `answer` | An answer is right when |
| --- | --- |
| `"exact"` | it equals the original's, byte for byte. The default |
| `{ "numbers": 0.0001 }` | the text is equal and every number is within that part of the original's |
| `{ "check": "<command>" }` | the command exits 0. It finds the outputs at `$RETHINK_WANT` (the original's) and `$RETHINK_GOT`, files at `$RETHINK_WANT_OUT` and `$RETHINK_GOT_OUT`, the input at `$RETHINK_INPUT` |

A check fits where many answers are right: a valid plan, a file that unpacks to itself. Answers are held in
memory, so let a program with a very large one print a checksum of it.

## What counts as better

| Field | Default | What it says |
| --- | --- | --- |
| `score` | `"time"` | `"time"`, `"memory"` or `"cpu"`, which the judge measures itself, or `{ "line": "p99", "better": "lower" }` for a line the program prints: `p99: 12.5` |
| `limits` | none | By measure, bounds a version has to keep: `atMost` and `atLeast` in the measure's unit (milliseconds, bytes), `atMostTimes` and `atLeastTimes` against the original on the same input |
| `rivals` | none | Known tools to run on the same inputs: `name` and `run`. They are the bar: measured at the start and at the end, and the report opens with where the result stands to them |
| `minGain` | 0.01 | The least gain that counts. 0.001 when the score has no noise, as a size has none |
| `maxLoss` | 0.05 | How far a scenario may fall below the original. For a simplification, the loss that has to be ruled out; for a repair (`--fix`), the one that has to be proven to turn it down |
| `rounds` | `[5, 10, 20]` | After how many rounds the judge asks whether the answer is clear. `[3, 6]` for runs that take a minute |

Memory is the peak of the biggest process that a scenario starts; `cpu` is the time of all its processes on all cores together. The
system's `time` measures both, in Linux GNU's. Where it is there, the report always says what they came to: when neither is the score or a limit, they are
weighed in runs of their own after the last race, since weighing adds a millisecond or two to a run.

## When it stops

| Field | Default | What it says |
| --- | --- | --- |
| `target` | none | At this many times the original |
| `budget.tries` | 40 | Versions judged |
| `budget.minutes` | 240 | Time since the start |
| `budget.dry` | 12 | Versions in a row without a gain |
