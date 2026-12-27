---
name: status
description: Show this session's localix-loop - goal, score, iterations kept and rolled back, what waits for a person.
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/loop.mjs" *)
---

# localix-loop status

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/loop.mjs" status --session ${CLAUDE_SESSION_ID}`

Tell the person, in a few lines, where the loop stands: the score against the target, how many
iterations were kept and rolled back, and anything waiting for them. Do not start new work.
