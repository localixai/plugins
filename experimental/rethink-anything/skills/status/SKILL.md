---
name: status
description: Show where this repository's search stands - how much better the best version is, which designs are being built, what was tried and what was learned.
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs" *)
---

In Codex, read [codex.md](../codex.md) first: where the scripts are, and what is done another way.

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs" status`

Tell the person in a few lines how much better the champion is, on which level the gain was made, what
the other lines are at, and what was learned. Do not start new work.
