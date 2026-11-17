#!/usr/bin/env node
// SessionStart hook (compact, resume): hands the brief back after the context was summarized or
// the session reopened, so the loop never runs on a forgotten goal.

import { emit, findTop, readStdin } from '../lib/io.mjs'
import { loopForSession, readJournal } from '../lib/state.mjs'
import { brief } from '../lib/text.mjs'

const input = await readStdin()
try {
  const top = findTop(input)
  const loop = top && input.session_id ? loopForSession(top, input.session_id) : null
  if (loop && loop.state.status === 'active') {
    const journal = readJournal(loop.paths.journal)
    emit({
      hookSpecificOutput: {
        hookEventName: 'SessionStart',
        additionalContext: `A localix-loop is running in this session (${input.source === 'compact' ? 'the conversation was just summarized' : 'the session was reopened'}). Carry on with it.\n\n${brief({ ...loop, journal })}`,
      },
    })
  }
} catch {
  // No brief is better than a broken session start.
}
