#!/usr/bin/env node
// Stop hook. While the session's search is open and has budget, a turn's end is not the end: the
// agent gets the standing and goes on. At the budget, the target, or three turns in a row with no
// try, the search is finished here.

import { ending } from '../lib/budget.mjs'
import { finish } from '../lib/finish.mjs'
import { emit, sessionSearch } from '../lib/hook.mjs'
import { handedText, report } from '../lib/report.mjs'
import { idleTurns, setIdle } from '../lib/store.mjs'
import { goOn } from '../lib/text.mjs'

const IDLE_LIMIT = 3

// Work that wakes the session when it is done: builders at their lines, a try in the background.
const atWork = (task) => ['subagent', 'teammate', 'workflow'].includes(task.type) || (task.type === 'shell' && /rethink\.mjs/.test(task.command ?? ''))

try {
  const { event, search } = await sessionSearch()
  if (search && !(event.background_tasks ?? []).some(atWork)) {
    const idle = idleTurns(search) + 1 // a try sets it back to 0
    setIdle(search, idle)
    const reason = ending(search) ?? (idle > IDLE_LIMIT ? `${IDLE_LIMIT} turns without a try` : undefined)
    if (reason) {
      const ended = finish({ cwd: search.top, reason })
      emit({ systemMessage: `rethink-anything: ${report(ended)}\n${handedText(ended)}` })
    } else emit({ hookSpecificOutput: { hookEventName: 'Stop', additionalContext: goOn(search) } })
  }
} catch (error) {
  // The turn ends: an agent must not be kept going by a judge that cannot judge.
  emit({ systemMessage: `rethink-anything: ${error.message}` })
}
