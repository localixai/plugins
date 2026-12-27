#!/usr/bin/env node
// SessionStart hook, after a compaction or a resume: the standing of the session's search.

import { emit, sessionSearch } from '../lib/hook.mjs'
import { goOn } from '../lib/text.mjs'

const { search } = await sessionSearch()
if (search) emit({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: goOn(search) } })
