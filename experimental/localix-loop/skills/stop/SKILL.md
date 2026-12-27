---
name: stop
description: Stop this session's localix-loop. The working tree keeps the best version for the person to review and commit.
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/loop.mjs" *)
---

# Stop the localix-loop

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/loop.mjs" stop --session ${CLAUDE_SESSION_ID}`

The loop has stopped. Tell the person the result in a few lines and how to review it: `git diff`
and `git status` show the loop's whole change, which they commit themselves. Do not make further
changes.
