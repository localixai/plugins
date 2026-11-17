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
