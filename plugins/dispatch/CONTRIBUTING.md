# Contributing

```sh
npm test                  # the core and the commands, on Node 20 or newer
npm run validate          # the plugin's manifest, skills and hooks, as Claude Code reads them
claude --plugin-dir .     # the working tree in a real session, without installing it
```

`AGENTS.md` has the layout and the rules (D1–D7) every change keeps; cite the rule a change
touches.

## What a change has to keep

- **Transcripts are read, never written (D1).** A test hashes a transcript before and after every
  command that reads it.
- **The plan decides when (D3).** A change to the queue's rules changes the property test in
  `test/queue.test.mjs` with them.
- **A defect gets a test first.** Reproduce it with the transcripts `test/helpers.mjs` writes, see
  it fail, then fix it.
