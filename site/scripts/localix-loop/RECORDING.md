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

## A project from scratch

`scripts/record-scratch.exp` records a session that builds a project from a `SPEC.md` in an empty
folder (the quality bench's tracker, for one), with the bench's model, tools and refusals:

1. Copy the `SPEC.md` into an empty folder outside this repository, `git init` and commit it; copy
   the plugin to a neutral folder as above. No other session may run in that folder.
2. Record, with Claude Code's session variables unset:

   ```sh
   asciinema rec --headless --window-size 110x36 --overwrite \
     -c "expect scripts/record-scratch.exp <task folder> <plugin folder> '<prompt>'" <task>.raw.cast
   ```

   The prompt is what a person would type, for example
   `/localix-loop:start Build the issue tracker that SPEC.md describes, backend and page, on Bun, in this empty folder. Start right away without asking me anything, with a budget of 10 iterations.`
