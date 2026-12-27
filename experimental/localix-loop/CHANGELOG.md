# Changelog

## Unreleased

- **The docs come with the plugin,** in its `docs/` folder, and are on localix.ai/plugins/docs as before. The
  plugin's page is its folder on GitHub: the address in `/plugin` leads there.

## 0.2.0

- **A session with no loop hardly pays for the guard.** It started Node and git before every Read,
  Edit and Bash, some 70 ms each time on a Mac, only to find no loop; a small shell script looks
  first now, in about 10 ms (L3).
- **An install path with a space in it works,** and the checks a loop's brief asks for no longer need a
  permission of their own: the skills allowed the same command under another spelling.
- **A quiet support line:** the report a loop writes when it ends (`REPORT.md`) closes with one
  line about buying the lab a coffee, and so does the foot of the `/localix-loop` panel, muted. Not
  in the brief, the Stop hook's messages, the status line or a notification.
- **A general fix at the visible target is progress.** When the visible checks were all passing and
  hidden checks still failed, the brief asked for a general solution, but a general solution scores
  no higher on the visible checks, so the judge rolled it back as a tie, every time: such a loop
  could only run out of budget, never be done. A change at the best's own score that passes more
  hidden checks is now kept, by the judge and by a mid-turn check; a tie that passes no more is
  still rolled back. Found by the new simulation: with an agent that special-cases a fifth of its
  tries, 10% of loops were accepted before and 80% after; with every kind of mistake at once, 25%
  and 73%.
- **A deterministic simulation** (`bench/sim/`, `npm run sim`). The same seeded agent, with the
  same mistakes in the same order, works with and without the loop; the loop's side runs the real
  judge on real git repositories. One kind of mistake at a time (wrong tries, broken features,
  special cases, weakened tests, an early "done") and all of them together. No model and no
  network; the same seeds give the same numbers, and the results file carries a fingerprint to
  show it.
- **A test dependency no longer stops the loop from starting.** The examiner adds one when the tests
  need it (a DOM for the page), and the start then refused the uncommitted manifest and lock file;
  the agent, told to pass `--allow-dirty` only with the person's word, ended its turn with no loop.
  The examiner's report now names those files, and `/localix-loop:start` starts with them in the
  baseline. Found by the quality bench on Linux: step 3's first round started no loop.
- **Hidden checks are run before a loop starts on them.** The examiner says when it could not run
  them, and the start waits until they print their score. Its page tests wait for an action's own
  effect, not for an element the page already had. Found by the quality bench: a hidden test sent
  an issue before the new project existed, and hidden checks the examiner had edited without
  running crashed; each time the app was right, and the loop, unable to see why, stopped.
- **A project that ignores `.claude/` keeps working with design subagents.** The snapshot left
  subagents' worktrees out with a pathspec naming `.claude/worktrees`, and `git add` refuses a
  pathspec that names an ignored path: once a design subagent made its worktree in such a project,
  the judge failed and the loop stopped, and the next start failed too. The worktrees are now left
  out by name only where git does not ignore them already. Found by the quality bench: step 0's
  loop stopped on its first stall.
- **A start that fails leaves nothing behind.** It removes the new loop's folder and refs, and
  moves hidden checks written inside the tree out of it only once the loop has started: before, a
  failed start lost them.
- **The brief says a general fix counts.** At the visible target with hidden checks failing, the
  brief now tells the agent that a change keeping the visible score and passing more hidden checks
  is kept. Found by the quality bench: without it, the agent reasoned that nothing could be kept
  and stopped the loop with a right app.
- **The examiner's tests run in UTC.** The score script and the hidden checks' runner start the
  tests and every server they start with `TZ=UTC`. Found by the quality bench, again: a test
  compared the server's local date with the date in UTC, which differ for two hours after midnight
  east of UTC, and the test carried over into every later goal, stopping each loop.
- **The bench runs on Linux.** The acceptance test starts Chrome without its sandbox on Linux,
  where Ubuntu 23.10 and later refuse it to an unprivileged user and Chrome exits (the app under
  test already runs as the same user, so the sandbox guarded nothing). Its calibration on Linux
  passes as on macOS: 52 of 52 checks at step 0, 68 of 68 at step 5. `meta.managedPlugins` reads
  the Linux managed settings too.
- **The plugin's page.** One description in the manifest, the marketplace and the README; a
  homepage and repository in the manifest; `CONTRIBUTING.md` and `SECURITY.md`.

- **A next goal keeps the hidden checks.** A loop started without `--holdout` in a project whose
  definition names hidden checks ran them from a folder that did not exist: they failed every time
  and the loop could never be done. It now carries the last loop's hidden checks over, and refuses
  to start when there are none anywhere. `loop.mjs hidden --to <dir>` copies them out for the
  examiner, who brings them up to the new goal like the visible tests.
- **The examiner covers every number in the spec.** It goes through the spec sentence by sentence,
  makes every limit, default, order, format and error a case of its own, and reports any sentence
  no case covers. Found by the quality bench: a loop called itself done with a page-size maximum
  untested.
- **A rollback sees every change.** A snapshot started from a copy of the person's index stamped
  with the time of the copy, so git trusted its stored file stats and could miss an edit of the
  same size made in the same second as the index; the rollback then left it in place. The copy now
  keeps the index's own time, and git re-reads such entries. Found as a rare test failure.
- **The bench's results.** README, `bench/README.md` and the site show the quality chain's numbers
  as `bench/src/summary.mjs` prints them, with what they say: on this project one plain prompt was
  right every time, and the loop added checking, not correctness. Each run now records its own
  plugin version and date; the runs measured again had theirs written in from the git history.
- **The examiner stays in the repository.** It looks for what its tests need in the project's
  runtime and dependencies, and adds a test dependency when one is missing, instead of searching
  the home folder. Found by the quality bench: a search of the whole home folder for a DOM library
  ran until the session's time ran out.
- **The examiner's tests are held to the spec.** Each case expects what the spec says, reads no
  real clock or time zone, scopes every part of a selector list, and stops what it starts. Found
  by the quality bench: a date compared in UTC against the server's local date failed after
  midnight, and an unscoped selector matched every `<i>` on the page; the loop could only stop.
- **A scorekeeper that leaves a server behind no longer stalls the judge.** It runs in a process
  group of its own with its output in a file: the judge goes on as soon as it exits and stops
  whatever it left running. Before, a test server it started kept the output open, and the judge
  waited for the whole timeout and took a finished score for a hung one. Found by the quality
  bench: one turn's judging took over an hour.
- **A start can't set a target out of reach.** A `score.target` above the most the scorekeeper
  counts is refused at the start, and the skill leaves the target out when the score prints
  `N / M`, so a next goal that adds cases keeps the right one. Found by the quality bench: a target
  one above the cases left a loop with every case passing and no way to be done.
- **The examiner runs in the foreground.** A start that sent it to the background and ended its
  turn left no loop at all in a headless run; the skill and the examiner's description now say to
  wait for its report in the same turn.
- **Hidden checks always run.** A hidden folder given to a definition that names no `holdout.run`
  never ran, and the loop could call itself done without it. Now the folder's `run.mjs` is the
  command, and a folder without one is refused at the start.
- **The examiner proves its score can count a pass.** It counts from the runner's machine-readable
  report or exit codes, never from text a runner prints only to a terminal, and before handing
  over it adds a case that always passes, runs the score piped as the loop will, and sees it go up.
  Found by the quality bench: a score script read `bun test`'s terminal-only lines and stayed at 0,
  so the loop could only stop and say the goal was out of reach.
- **The bench's acceptance can't hang.** A request to the app and a call into the page each time
  out at 15 s, and a page whose script never ends fails its checks at once instead of stopping the
  run; the app and Chrome are stopped if the run is cut short. One approach's app looped forever
  on a bold comment, and its steps 3 to 5 were measured as "did not finish"; they are measured again.

- **Repackaged around quality.** "Done" means proven; the README and the site say what that
  guarantees and why a run that checks every step is worth more than one that is cheaper. The
  speed and cost bench (its tasks, results and charts) is gone, with its tasks; the history keeps
  them.
- **The quality bench** (`bench/src/chain.mjs`): one project built from an empty folder and changed
  five times, each approach in one session, with the bench's own acceptance test after every round
  and what failed told back as a person would. It counts first-time right, rounds of corrections,
  defects left, regressions and every "done" that was not. The acceptance was calibrated against a
  reference implementation of each step first (`e2e/calibrate/tracker-reference-chain/`); a racy
  logout check and a line of spec 5 were fixed on the way.
- **Next goals in the same project.** `/localix-loop:start` in a project that ran a loop has the
  examiner extend its scorekeeper: new cases for the new goal, a failing case first for a reported
  bug, old cases kept and changed only where the goal changes them, each named.

- Small units: when the score counts checks, the brief says to take one failing feature at a time,
  make it pass, save it with `check`, then the next, and never rewrite what passes; the examiner
  groups its tests by feature and its score script prints the failures by feature.

- A new project, from an empty folder: `/localix-loop:start` says to `git init` first, and when
  nothing measures the goal yet, the new `examiner` subagent writes the scorekeeper (tests, a score
  script, hidden checks outside the working tree) instead of the agent that will write the code;
  it proves the tests fail before anything is built. The start accepts a tree whose only changes
  are new files the definition protects (the examiner's tests), so it needs no `--allow-dirty`.
- The bench has a task from scratch, `notes-app`: an empty folder with a spec, measured by an
  acceptance test no approach sees; `bench/src/adopt.mjs` measures a recorded session the same way.

- The mod is quiet: the panel opens only on `/localix-loop`, no toast pops up over the chat, the loop's end is a system notification, and the status line counts the iteration in progress (`#1` during the first turn, not `#0`). It no longer hooks `classic.Stop`, so Claude Code's notice that the hook was skipped is gone from the chat.
- The check command has no `--session`: the session comes from `CLAUDE_CODE_SESSION_ID`, which Claude Code sets in every Bash call.

- The panel lists each turn once: a version saved mid-turn by `check` is in its turn's verdict, not a second line with the same number.
- A site in `site/` (from the lab's site template): the landing with a recorded live session, the docs, and the bench's results. The repository is its own plugin marketplace (`.claude-plugin/marketplace.json`).

- Measured with designs in parallel and the hidden-check gate: compress 1.3595, 1.3795 and 1.3982
  bits per byte (ralph-loop 1.4743, `/goal` 1.4942, one prompt 1.5211); wordfreq 37 and 46 ms
  (one prompt 77, `/goal` 78.5, ralph-loop 120, all timed again on one quiet machine).

- The stall brief tells each design subagent that its working directory is its worktree: no `cd`,
  and a refused command is retried plainly. In two of three runs every subagent began with `cd
  <worktree> && …`, was refused, and gave up without measuring its design.

- Hidden checks gate every new best, not only the end. They run when the loop starts and on each
  version that beats the best (at the end of a turn or by `check`); a version that passes fewer of
  them than the best did is rolled back as overfitting (`⚠` in the report and the panel) and the
  agent is told why. On compress the agent primed its model with the scored files themselves: the
  visible score fell from 1.52 to 0.97 while hidden checks went from 4 / 4 to 1 / 4, and the loop
  kept it as the best, so no honest change could beat it.

- At a stall the brief asks for three designs from first principles at once, one subagent each in
  its own worktree (isolation: worktree), and for the best to be measured with check.
- Snapshots leave out `.claude/worktrees/`, where Claude Code puts a subagent's worktree: no
  rollback deletes a design a subagent is still writing.

- "Cannot be reached" ends the loop only when said twice with no progress between. On compress
  the agent said it, improved the best by 1.2% the next turn and said it again, and the loop
  stopped five turns early.

- A stall of any kind (a turn with no change, turns without progress, diminishing returns) gets one
  answer in the brief: a new design from first principles beside the current one, kept by check
  only if it is better.

- The brief asks for every turn to be worked as if it were the only one. On wordfreq the agent
  ended its first turn after one idea (224 ms) and inched on, while one plain session, knowing it
  had one chance, reached 84 ms.

- `scripts/drive.mjs`: the fresh-session mode for long runs, each turn in a new `claude -p`
  session with the brief and the notes as its only memory.

- The brief says when tuning runs out: when the last two gaining turns each moved the score by
  less than a quarter of the best turn, it asks for a structurally different idea.

- Fixed: a scorekeeper that printed a score line at the baseline and later failed before printing
  one (a rule check that exits early) was read by its exit code as 0, which a lower-is-better
  loop took for a perfect score and ended as done. The baseline's form is now required.

- Turns work like a session without a loop: the agent tries as much as it can in one turn and
  measures with `loop.mjs check`, which saves every better version at once. A turn that ends worse
  goes back to the last saved version instead of to where the turn began.

- Draft iterations: `<loop-draft>` keeps a change unscored for up to three turns, so a
  change too big for one turn is judged whole instead of rolled back half-done.

- The first version. Loop setup with `/localix-loop:start`. A judge on every Stop: protected paths,
  the scorekeeper run by the loop, keep or roll back by tree snapshot, hidden checks, budgets, a
  plateau, pause for a person, stop when stuck. A guard on edits, git takeovers and the hidden
  checks. `NOTES.md` and `REPORT.md` written from the journal. A read-only `checker` subagent. A
  panel, status line and toasts as a mod.
- The bench (`bench/`): every task run with localix-loop, the `ralph-loop` plugin, `/goal` and one
  plain prompt, checked again by the harness; the reference measurement is
  `bench/results/baseline.json` and the README's comparison is drawn from it.
