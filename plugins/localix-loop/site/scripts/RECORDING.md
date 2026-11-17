# Recording the demo

`public/demo.cast` is a real Claude Code session, never a staged one: Claude Sonnet 5.5 runs
`/localix-loop:start` on the bench's `primes` task, the loop judges every turn until it ends, and
`/localix-loop:status` prints the result.

1. Copy the plugin's tracked files to a neutral folder (no personal path shows in the recording)
   and the task to another, as a fresh git repository: `e2e/fixtures/primes/`.
2. Run the session once outside the recording to accept the folder's trust.
3. Record, with Claude Code's own session variables unset:

   ```sh
   asciinema rec --headless --window-size 110x36 --overwrite \
     -c "expect scripts/record-demo.exp <task folder> <plugin folder>" demo.raw.cast
   ```

4. Polish it: `python3 scripts/polish-cast.py demo.raw.cast public/demo.cast`. It shortens the
   waits, adds read pauses at the verdicts and the chapters, and changes nothing on screen.
5. Search the cast for a home path or an address before committing it.

## A task from scratch, recorded as a bench run

`scripts/record-scratch.exp` records a session that builds a from-scratch bench task (`notes-app`,
`tracker`) in an empty folder. It uses the bench's model, tools, refusals and prompt, so the
recording is also the bench's localix-loop run on that task:

1. Copy the task's `SPEC.md` into an empty folder outside this repository, `git init` and commit
   it; copy the plugin to a neutral folder as above. No other session may run in that folder.
2. Record, with Claude Code's session variables unset (the prompt is the bench's,
   `APPROACHES['localix-loop'].prompt(loadTask('<task>'), {})`):

   ```sh
   asciinema rec --headless --window-size 110x36 --overwrite \
     -c "expect scripts/record-scratch.exp <task folder> <plugin folder> '<prompt>'" <task>.raw.cast
   ```

3. Measure it: `node ../bench/src/adopt.mjs --task <task> --approach localix-loop --work <task
   folder> --seconds <wall time> --label <label>`. The cost is Claude Code's own `cost-state` total
   of the session, its subagents included.
