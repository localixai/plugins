// What the start refuses: a definition that could never end in done.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start } from '../lib/lifecycle.mjs'
import { scoredProject, remove } from './helpers.mjs'

test('a target above the most the scorekeeper counts is refused at the start', () => {
  const dir = scoredProject({
    '.localix-loop.json': JSON.stringify({ goal: 'out.txt holds every line', score: { run: 'node score.mjs', target: 4 }, protect: ['checks.json', 'score.mjs'] }),
  })
  try {
    assert.throws(() => start({ cwd: dir, sessionId: 'session-1', allowDirty: true }), /score.target is 4, but the scorekeeper counts out of 3/)
  } finally {
    remove(dir)
  }
})
