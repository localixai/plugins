# Recording the demo

The README's `demo.gif` is a real Claude Code session with real data, recorded with asciinema. It is
never staged or written by hand: to change it, record again.

## Record again

From this plugin's folder:

```bash
brew install asciinema agg            # asciinema 3.x, and agg for the GIF
# Run from a plain terminal. Inside a Claude Code session, unset its variables first, or the
# nested claude may behave as a child session:
env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT -u CLAUDE_CODE_SESSION_ID -u CLAUDE_CODE_CHILD_SESSION \
    -u CLAUDE_CODE_MESSAGING_SOCKET -u CLAUDE_CODE_MESSAGING_TOKEN -u CLAUDE_PID -u CLAUDE_EFFORT \
  asciinema rec --headless --window-size 110x36 --overwrite \
    -c "expect assets/source/record.exp $PWD" assets/source/demo.raw.cast
python3 assets/source/polish.py assets/source/demo.raw.cast /tmp/demo.cast
# The theme: the ground, the text, then the terminal's sixteen colours.
agg --theme 000000,e6e6e6,1a1a1a,ef7a6d,8bd49c,e7c97a,8fb6e8,c3a6f0,7fd0d6,cfcfcf,7c7c7c,f39185,a3e0b1,f0d897,a9c8f0,d3bdf5,9adde2,ffffff \
  --font-size 22 --speed 1.25 --fps-cap 24 --last-frame-duration 4 /tmp/demo.cast assets/demo.gif
```

`record.exp` starts `claude --model sonnet` in the folder it is given, types
`/tokendoctor:sessions 30`, waits for the answer, then runs `!tokendoctor-sessions --by day --days 10`
(shell mode: the table itself is deterministic). Change what it types there.

## What we learned

- **expect only relays output while it is reading.** `sleep` between `send`s records nothing after
  the `spawn` line. Wait with `expect -timeout N eof {} timeout {}` (the `wait` proc in the script).
- **Use `--headless` and a fixed `--window-size`.** The recording then does not depend on the terminal
  you run it from.
- **Fixed waits, then trim.** Waiting for the model by pattern is fragile in a TUI; wait generously
  (80 s for a skill) and let `polish.py` cut the dead time.
- **Polish in the file, not in the player.** `polish.py` keeps typing at a human pace, runs the model's
  thinking and streaming fast, and adds a pause after each answer to read it.
- **Pick what goes in the frame.** A model answer can be wrong on camera (a first take had the
  audit claim a setting was missing when it was set). Prefer a skill answer you have read, plus a
  deterministic command (`!tokendoctor-sessions --by day`).
- **Check for private data before publishing.** The demo shows real usage shares and project
  names on purpose; scan the cast for home paths, emails, keys and session ids:
  `grep -E '/Users/|@|sk-ant|[0-9a-f]{8}-[0-9a-f]{4}' assets/source/demo.raw.cast`.
- **To look at a frame**, cut the cast at a time and render it: `agg` to GIF, then
  `ffmpeg -i x.gif -vf "select=eq(n\,LAST)" -frames:v 1 x.png`.

`context-chart.mjs` draws the chart of `docs/proof.md`: `node assets/source/context-chart.mjs`.
