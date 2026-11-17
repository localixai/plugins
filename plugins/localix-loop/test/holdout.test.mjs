import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { check } from '../lib/check.mjs'
import { judge } from '../lib/judge.mjs'
import { start, status } from '../lib/lifecycle.mjs'
import { scoredProject, writeFiles, read, remove } from './helpers.mjs'

const S = 'session-1'
const turn = (dir, message = '') => judge({ cwd: dir, sessionId: S, lastMessage: message })

// Hidden checks that a solution fitted to the visible checks fails: two pass unless out.txt holds
// a line "memorised", which stands for anything learned from the scored files themselves.
function withHidden() {
  const dir = scoredProject({
    '.localix-loop.json': JSON.stringify({
      goal: 'out.txt holds every line checks.json expects',
      score: { run: 'node score.mjs' },
      protect: ['checks.json', 'score.mjs'],
      holdout: { run: 'node "$LOCALIX_LOOP_HOLDOUT/hidden.mjs"' },
      budget: { iterations: 10, plateau: 4 },
    }),
  })
  const hidden = mkdtempSync(join(tmpdir(), 'localix-loop-hidden-'))
  writeFileSync(
    join(hidden, 'hidden.mjs'),
    [
      "import { readFileSync } from 'node:fs'",
      "const fitted = readFileSync('out.txt', 'utf8').split('\\n').includes('memorised')",
      'console.log(`score: ${fitted ? 0 : 2} / 2`)',
      'process.exit(fitted ? 1 : 0)',
    ].join('\n'),
  )
  return { dir, hidden }
}

test('a better score that loses hidden checks is rolled back as overfitting, never a new best', () => {
  const { dir, hidden } = withHidden()
  try {
    start({ cwd: dir, sessionId: S, holdoutDir: hidden, allowDirty: true })
    assert.equal(status({ cwd: dir, sessionId: S }).state.bestHidden, 2, 'the starting count is taken')

    writeFiles(dir, { 'out.txt': 'alpha\nbeta\nmemorised\n' })
    let result = turn(dir)
    assert.match(result.message, /rolled back: 2 \/ 3 lost hidden checks · best 0 \/ 3/)
    assert.match(result.context, /hidden checks dropped from 2 \/ 2 pass to 0 \/ 2 pass/)
    assert.equal(read(dir, 'out.txt'), '', 'the files are back at the best')

    writeFiles(dir, { 'out.txt': 'alpha\nbeta\n' })
    result = turn(dir)
    assert.match(result.message, /kept, score 2 \/ 3/)
    const loop = status({ cwd: dir, sessionId: S })
    assert.deepEqual(loop.journal.map((e) => e.kind), ['baseline', 'overfit', 'kept'])
  } finally {
    remove(dir)
    remove(hidden)
  }
})

test('check measures a fitted version but does not save it, and says why', () => {
  const { dir, hidden } = withHidden()
  try {
    start({ cwd: dir, sessionId: S, holdoutDir: hidden, allowDirty: true })
    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\nmemorised\n' })
    assert.match(check({ cwd: dir, sessionId: S }), /Score 3 \/ 3: not saved: the hidden checks dropped/)
    assert.match(check({ cwd: dir, sessionId: S }), /not saved, as measured before/)
    assert.equal(status({ cwd: dir, sessionId: S }).state.bestScore, 0)

    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\n' })
    assert.match(check({ cwd: dir, sessionId: S }), /saved/i)
    const result = turn(dir)
    assert.equal(result.continue, false)
    assert.match(result.message, /done: the target is reached and hidden checks pass \(2 \/ 2 pass\)/)
  } finally {
    remove(dir)
    remove(hidden)
  }
})
