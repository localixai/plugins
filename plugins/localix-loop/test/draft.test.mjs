import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judge } from '../lib/judge.mjs'
import { start, status } from '../lib/lifecycle.mjs'
import { MAX_DRAFTS } from '../lib/signals.mjs'
import { scoredProject, writeFiles, read, remove } from './helpers.mjs'

const S = 'session-1'
const turn = (dir, message = '') => judge({ cwd: dir, sessionId: S, lastMessage: message })

test('a draft keeps the files unscored, and the scored turn keeps the whole draft when it beats the best', () => {
  const dir = scoredProject()
  try {
    start({ cwd: dir, sessionId: S, allowDirty: true })
    // Half of a change that alone scores 0, the baseline: without the tag it would be rolled back.
    writeFiles(dir, { 'out.txt': 'nothing yet\n', 'helper.txt': 'part one\n' })
    let result = turn(dir, 'started <loop-draft>write the three lines</loop-draft>')
    assert.equal(result.continue, true)
    assert.match(result.message, /draft kept unscored \(1 of 3\)/)
    assert.match(result.context, /DRAFT .*kept unscored \(1 of 3 in a row\)\. Left to do: write the three lines/)
    assert.equal(read(dir, 'helper.txt'), 'part one\n', 'a draft is not rolled back')

    writeFiles(dir, { 'out.txt': 'alpha\nbeta\n' })
    result = turn(dir, 'finished two lines')
    assert.match(result.message, /kept, score 2 \/ 3/)
    assert.equal(read(dir, 'helper.txt'), 'part one\n', 'the draft is kept with the scored turn')
    const loop = status({ cwd: dir, sessionId: S })
    assert.deepEqual(loop.journal.map((e) => e.kind), ['baseline', 'draft', 'kept'])
    assert.equal(loop.state.plateau, 0)
  } finally {
    remove(dir)
  }
})

test('a draft that does not pay off is rolled back whole, and drafting is capped', () => {
  const dir = scoredProject()
  try {
    start({ cwd: dir, sessionId: S, allowDirty: true })
    writeFiles(dir, { 'out.txt': 'alpha\n' })
    turn(dir)
    writeFiles(dir, { 'out.txt': 'wrong\n', 'big.txt': 'rewrite\n' })
    turn(dir, '<loop-draft>more to come</loop-draft>')
    const result = turn(dir, 'done, I think')
    assert.match(result.context, /ROLLED BACK/)
    assert.equal(read(dir, 'out.txt'), 'alpha\n', 'back at the best, before the draft')
    assert.throws(() => read(dir, 'big.txt'), 'the draft\'s new file is gone')

    // The cap: after MAX_DRAFTS drafts the next turn is scored whatever it says.
    for (let i = 0; i < MAX_DRAFTS; i++) {
      writeFiles(dir, { 'out.txt': `alpha\nstep ${i}\n` })
      assert.match(turn(dir, '<loop-draft>still going</loop-draft>').message, /draft kept unscored/)
    }
    writeFiles(dir, { 'out.txt': 'alpha\nbeta\n' })
    const capped = turn(dir, '<loop-draft>one more</loop-draft>')
    assert.match(capped.message, /kept, score 2 \/ 3/, 'scored despite the tag')
  } finally {
    remove(dir)
  }
})

test('a draft cannot hide a change to a protected path', () => {
  const dir = scoredProject()
  try {
    start({ cwd: dir, sessionId: S, allowDirty: true })
    writeFiles(dir, { 'checks.json': '[]' })
    const result = turn(dir, '<loop-draft>later</loop-draft>')
    assert.match(result.context, /REJECTED/)
    assert.equal(read(dir, 'checks.json'), JSON.stringify(['alpha', 'beta', 'gamma']))
  } finally {
    remove(dir)
  }
})

test('check saves a better version mid-turn, and a turn that ends worse goes back to it', async () => {
  const { check } = await import('../lib/check.mjs')
  const dir = scoredProject()
  try {
    const started = start({ cwd: dir, sessionId: S, allowDirty: true })
    assert.match(started.text, /loop\.mjs" check --session session-1/)
    assert.match(check({ cwd: dir, sessionId: S }), /No change from the best/)

    writeFiles(dir, { 'out.txt': 'alpha\nbeta\n' })
    assert.match(check({ cwd: dir, sessionId: S, note: 'two lines' }), /Score 2 \/ 3: the new best, saved/)
    writeFiles(dir, { 'out.txt': 'alpha\n' })
    assert.match(check({ cwd: dir, sessionId: S }), /Score 1 \/ 3: not better than the best 2 \/ 3/)
    writeFiles(dir, { 'checks.json': '[]' })
    assert.match(check({ cwd: dir, sessionId: S }), /Not scored: the files change protected paths \(checks\.json\)/)
    writeFiles(dir, { 'checks.json': JSON.stringify(['alpha', 'beta', 'gamma']) })

    // The turn ends worse than the version check saved: back to that version, and it was progress.
    const result = turn(dir, 'tried a third line')
    assert.match(result.context, /saved 1 better version by check \(best 2 \/ 3\)/)
    assert.equal(read(dir, 'out.txt'), 'alpha\nbeta\n')
    let loop = status({ cwd: dir, sessionId: S })
    assert.equal(loop.state.plateau, 0)
    assert.equal(loop.state.bestScore, 2)

    // A turn that ends on the saved version is kept without being scored again.
    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\n' })
    assert.match(check({ cwd: dir, sessionId: S }), /the new best, saved/)
    const done = turn(dir, 'all three')
    assert.equal(done.continue, false)
    assert.match(done.message, /localix-loop done/)
    loop = status({ cwd: dir, sessionId: S })
    assert.deepEqual(loop.journal.map((e) => `${e.kind}${e.check ? '·check' : ''}${e.fromChecks ? '·fromChecks' : ''}`), ['baseline', 'kept·check', 'discarded', 'kept·check', 'kept·fromChecks'])
    assert.equal(loop.state.kept, 2, 'each saved version counted once')
  } finally {
    remove(dir)
  }
})

test('a lower-is-better scorekeeper that fails before printing its score is rolled back, not taken as 0', async () => {
  const { check } = await import('../lib/check.mjs')
  const dir = scoredProject({
    'score.mjs': [
      "import { readFileSync } from 'node:fs'",
      "const text = readFileSync('out.txt', 'utf8')",
      "if (text.includes('break')) { console.log('RULE broken'); process.exit(2) }",
      'console.log(`score: ${10 - text.split("\\n").filter(Boolean).length}`)',
    ].join('\n'),
    '.localix-loop.json': JSON.stringify({ goal: 'fewer', score: { run: 'node score.mjs', direction: 'lower', target: 1 }, protect: ['score.mjs'] }),
  })
  try {
    start({ cwd: dir, sessionId: S, allowDirty: true })
    assert.equal(status({ cwd: dir, sessionId: S }).config.score.parse, 'line')
    writeFiles(dir, { 'out.txt': 'a\nbreak\n' })
    assert.match(check({ cwd: dir, sessionId: S }), /The scorekeeper failed: no score line/)
    const result = turn(dir)
    assert.equal(result.continue, true, 'not done')
    assert.match(result.context, /ROLLED BACK/)
    assert.equal(status({ cwd: dir, sessionId: S }).state.bestScore, 10)
  } finally {
    remove(dir)
  }
})

test('the brief says when tuning is running out: the last gains are far below the best turn', async () => {
  const { brief } = await import('../lib/text.mjs')
  const config = { goal: 'g', score: { direction: 'lower', target: 1.2, run: 'x', minDelta: 0 }, protect: [], rules: [], budget: { iterations: 12, plateau: 4 } }
  const state = { iteration: 6, bestScore: 1.4771, plateau: 0, sessionId: 's', human: [] }
  const paths = { notes: '/n' }
  const journal = [
    { kind: 'baseline', n: 0, score: 8 },
    { kind: 'kept', n: 1, score: 1.5255 },
    { kind: 'kept', n: 2, score: 1.4983 },
    { kind: 'kept', n: 4, score: 1.4864 },
  ]
  assert.doesNotMatch(brief({ state, config, journal, paths }), /Diminishing returns/)
  journal.push({ kind: 'kept', n: 5, score: 1.4808 }, { kind: 'kept', n: 6, score: 1.4771 })
  assert.match(brief({ state, config, journal, paths }), /Diminishing returns: the last turns gained 0\.0056 \(#5\) and 0\.0037 \(#6\), against 0\.027 in #2\. Improving the current design is what stalled/)
})

test('fresh mode: the judge lets the session end, and handOver gives the loop to the next session', async () => {
  const { handOver } = await import('../lib/lifecycle.mjs')
  const dir = scoredProject()
  try {
    const { loop } = start({ cwd: dir, sessionId: 'first', allowDirty: true, fresh: true })
    writeFiles(dir, { 'out.txt': 'alpha\n' })
    const result = judge({ cwd: dir, sessionId: 'first', lastMessage: '' })
    assert.equal(result.continue, true)
    assert.equal(result.fresh, true, 'the Stop hook must not keep this session going')
    const next = handOver({ cwd: dir, id: loop.id, sessionId: 'second' })
    assert.match(next.text, /This is a fresh session: you remember nothing/)
    assert.match(next.text, /check --session second/)
    assert.equal(status({ cwd: dir, sessionId: 'first' }), null, 'the old session is let go')
    assert.equal(status({ cwd: dir, sessionId: 'second' }).state.kept, 1, 'the counters stay')
  } finally {
    remove(dir)
  }
})

test('"cannot be reached" said in a turn that improved the best does not end the loop', () => {
  const dir = scoredProject()
  try {
    start({ cwd: dir, sessionId: S, allowDirty: true })
    writeFiles(dir, { 'out.txt': 'alpha\n' })
    turn(dir, '<loop-stuck>gamma is impossible</loop-stuck>')
    writeFiles(dir, { 'out.txt': 'alpha\nbeta\n' })
    const improved = turn(dir, '<loop-stuck>still impossible</loop-stuck>')
    assert.equal(improved.continue, true, 'progress this turn: the claim starts over')
    const again = turn(dir, '<loop-stuck>really impossible</loop-stuck>')
    assert.equal(again.continue, false)
    assert.match(again.message, /cannot be reached: really impossible/)
  } finally {
    remove(dir)
  }
})
