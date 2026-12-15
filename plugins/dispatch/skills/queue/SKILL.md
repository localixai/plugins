---
name: queue
description: Show this session's dispatch queue - open tasks by priority, which worker has each, what goes now and what waits and why - and hand out what can go. Use after a worker reports, after a compaction, or when the person asks what is in work.
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/dispatch.mjs" *), Bash(dispatch *)
---

# The dispatch queue

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/dispatch.mjs" queue --data "${CLAUDE_PLUGIN_DATA}" --session ${CLAUDE_SESSION_ID}`

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/dispatch.mjs" live --data "${CLAUDE_PLUGIN_DATA}" --session ${CLAUDE_SESSION_ID}`

The commands below are `D`:
`node "${CLAUDE_PLUGIN_ROOT}/scripts/dispatch.mjs" <command> --data "${CLAUDE_PLUGIN_DATA}" --session ${CLAUDE_SESSION_ID}`.

1. A `reported` task waits for you: check the worker's report and its work, then `D done <task>`,
   or send it back with what is missing (it stays its task).
2. Hand out each `go` line as `/dispatch:route` step 4 says (`D wake` first for a past worker),
   then `D start <task> <agent>`. Leave every `wait` line alone: the plan says why it waits.
3. Tell the person in a few lines: what is at work and with whom, what waits and why, what is done.
