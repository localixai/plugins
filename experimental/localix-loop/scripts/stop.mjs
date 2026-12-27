#!/usr/bin/env node
// Stop hook: the judge. Runs one iteration of the session's loop, if it has an active one.

import { emit, findTop, readStdin } from '../lib/io.mjs'
import { judge } from '../lib/judge.mjs'
import { stop } from '../lib/lifecycle.mjs'

const input = await readStdin()
const top = findTop(input)
if (!top || !input.session_id) process.exit(0)

try {
  const result = judge({ cwd: top, sessionId: input.session_id, lastMessage: input.last_assistant_message })
  if (result === null) process.exit(0)
  if (result.continue && !result.fresh) {
    emit({
      systemMessage: result.message,
      hookSpecificOutput: { hookEventName: 'Stop', additionalContext: result.context },
    })
  } else {
    emit({ systemMessage: result.message })
  }
} catch (error) {
  // A judge that cannot judge must not keep the agent going on unverified work: stop the loop
  // and let the turn end. /localix-loop:resume goes on once the cause is fixed.
  try {
    stop({ cwd: top, sessionId: input.session_id, reason: `the judge failed: ${error.message}` })
  } catch {
    // the state itself is unreadable: the message below is all that is left to do
  }
  emit({ systemMessage: `localix-loop: the judge failed and the loop stopped: ${error.message}` })
}
