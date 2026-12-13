#!/usr/bin/env node
// dispatch's hooks: `hook.mjs start|stop|agent|session`, the event's JSON on stdin. lib/hooks.mjs
// decides; this reads the input, prints what it says, and swallows any failure: a hook never stops
// a session (D5).
import { readFileSync } from 'node:fs'
import { handle } from '../lib/hooks.mjs'
import { dataDir } from '../lib/paths.mjs'

try {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}')
  const out = handle(process.argv[2], input, dataDir())
  if (out) process.stdout.write(out)
} catch {
  // D5: the session goes on; the state is at worst one event behind.
}
