#!/usr/bin/env node
// PreToolUse hook: the guard. Refuses edits to protected paths and git commands that would take
// saving out of the loop's hands, while the session's loop is active. Silent otherwise.

import { checkerGuard, guard, isChecker } from '../lib/guard.mjs'
import { emit, findTop, readStdin } from '../lib/io.mjs'
import { loopForSession } from '../lib/state.mjs'

const input = await readStdin()
let decision = null
try {
  const top = findTop(input)
  const loop = top && input.session_id ? loopForSession(top, input.session_id) : null
  decision = isChecker(input.agent_type)
    ? checkerGuard({ tool: input.tool_name, input: input.tool_input })
    : guard({ loop, tool: input.tool_name, input: input.tool_input })
} catch {
  // The guard is the first layer only: the judge rolls back any change to a protected path.
  decision = null
}
if (decision) {
  emit({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: decision.reason,
    },
  })
}
