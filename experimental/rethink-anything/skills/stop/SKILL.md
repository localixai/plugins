---
name: stop
description: End the search now - the best version meets the original and the rivals once more and stays in the working tree.
disable-model-invocation: true
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs" *)
---

In Codex, read [codex.md](../codex.md) first: where the scripts are, and what is done another way.

Run `node "${CLAUDE_PLUGIN_ROOT}/scripts/rethink.mjs" finish "stopped by the person"` with a timeout of
600000 ms and tell the person what its report says: how much better, for each scenario, beside which
rivals, at what cost, and what was learned. Then show it as a page with the `rethink-anything:show` skill. Do
not start new work.
