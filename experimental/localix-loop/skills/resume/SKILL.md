---
name: resume
description: Go on with a localix-loop that paused for a person or stopped - optionally with an answer to its question or more iterations.
argument-hint: "[answer to the loop's question] [--more N] [--id LOOP-ID]"
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/loop.mjs" *)
---

# Resume the localix-loop

The person said: $ARGUMENTS

Work out from that what to pass, then run one command:

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/loop.mjs" resume --session ${CLAUDE_SESSION_ID} [--answer "<their answer>"] [--more <n>] [--id <loop id>]
```

- `--answer`: when the loop paused on a question, the person's answer, in their words. It becomes
  a rule for every later iteration.
- `--more <n>`: when the iteration budget is spent, how many more iterations to allow.
- `--id`: a loop from another session (after a restart); `node "${CLAUDE_PLUGIN_ROOT}/scripts/loop.mjs" list` names them.

It prints the next brief. Follow it: one coherent change toward the goal, checked with the scorekeeper, then end your turn.
