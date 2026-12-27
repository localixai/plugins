import assert from 'node:assert/strict'
import { test } from 'node:test'
import { uiView } from '../lib/persist.mjs'

const config = { goal: 'g', budget: { iterations: 10 }, score: { direction: 'lower', target: 12 } }
const state = { status: 'active', iteration: 1, bestScore: 9.9, baselineScore: 296.8, kept: 1, discarded: 0, human: [] }

test('the panel lists each turn once, without the saves made inside it', () => {
  const journal = [
    { n: 0, kind: 'baseline', score: 296.8 },
    { n: 1, kind: 'kept', score: 40, check: 1 },
    { n: 1, kind: 'kept', score: 9.9, check: 2 },
    { n: 1, kind: 'kept', score: 9.9 },
  ]
  const view = uiView({ id: 'x', state, config, journal })
  assert.deepEqual(view.history.map((step) => [step.n, step.score]), [[0, 296.8], [1, 9.9]])
})

test('while a turn runs, the last line shows its latest save', () => {
  const journal = [
    { n: 0, kind: 'baseline', score: 296.8 },
    { n: 1, kind: 'kept', score: 40, check: 1 },
  ]
  const view = uiView({ id: 'x', state, config, journal })
  assert.equal(view.last.score, 40)
  assert.deepEqual(view.history.map((step) => step.n), [0])
})
