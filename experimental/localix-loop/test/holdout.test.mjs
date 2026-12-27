import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { check } from '../lib/check.mjs'
import { judge } from '../lib/judge.mjs'
import { exportHoldout } from '../lib/holdout.mjs'
import { start, status, stop } from '../lib/lifecycle.mjs'
import { scoredProject, writeFiles, read, remove } from './helpers.mjs'
import { gitOk } from '../lib/git.mjs'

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

test('a next loop keeps the hidden checks of the last one, and a start without any refuses', () => {
  const { dir, hidden } = withHidden()
  try {
    assert.throws(() => start({ cwd: dir, sessionId: S, allowDirty: true }), /names hidden checks .* no earlier loop here kept any/)

    start({ cwd: dir, sessionId: S, holdoutDir: hidden, allowDirty: true })
    stop({ cwd: dir, sessionId: S })
    // The next goal starts with no --holdout: the hidden checks carry over and still count.
    start({ cwd: dir, sessionId: S, allowDirty: true })
    const next = status({ cwd: dir, sessionId: S })
    assert.equal(next.state.bestHidden, 2, 'the carried checks ran at the baseline')
    assert.equal(read(next.paths.holdout, 'hidden.mjs').includes('memorised'), true)
  } finally {
    remove(dir)
    remove(hidden)
  }
})

test('the last hidden checks can be copied out for the examiner, never over a folder in use', () => {
  const { dir, hidden } = withHidden()
  const out = join(mkdtempSync(join(tmpdir(), 'localix-loop-export-')), 'held')
  try {
    assert.throws(() => exportHoldout(dir, out), /no earlier loop here kept hidden checks/)
    start({ cwd: dir, sessionId: S, holdoutDir: hidden, allowDirty: true })
    stop({ cwd: dir, sessionId: S })
    const copied = exportHoldout(dir, out)
    assert.equal(copied.files, 1)
    assert.equal(read(out, 'hidden.mjs').includes('memorised'), true)
    assert.throws(() => exportHoldout(dir, out), /is not empty/)
  } finally {
    remove(dir)
    remove(hidden)
    remove(out)
  }
})

test('hidden checks given to a definition that names no command run through their run.mjs, or the start refuses', () => {
  const dir = scoredProject()
  const hidden = mkdtempSync(join(tmpdir(), 'localix-loop-hidden-'))
  try {
    writeFileSync(join(hidden, 'checks.mjs'), 'console.log("score: 1 / 1")')
    assert.throws(() => start({ cwd: dir, sessionId: S, holdoutDir: hidden, allowDirty: true }), /no `holdout.run` and the folder no run.mjs/)

    writeFileSync(join(hidden, 'run.mjs'), 'console.log("score: 3 / 3")')
    start({ cwd: dir, sessionId: S, holdoutDir: hidden, allowDirty: true })
    const loop = status({ cwd: dir, sessionId: S })
    assert.match(loop.config.holdout.run, /run\.mjs/)
    assert.equal(loop.state.bestHidden, 3, 'the hidden checks ran at the baseline')
  } finally {
    remove(dir)
    remove(hidden)
  }
})

// Hidden checks that the visible ones can't see: one passes only once out.txt also holds a line
// "general", which stands for the general solution the visible checks score no higher.
function withUnseenHidden() {
  const { dir, hidden } = withHidden()
  writeFileSync(
    join(hidden, 'hidden.mjs'),
    [
      "import { readFileSync } from 'node:fs'",
      "const general = readFileSync('out.txt', 'utf8').split('\\n').includes('general')",
      'console.log(`score: ${general ? 1 : 0} / 1`)',
      'process.exit(general ? 0 : 1)',
    ].join('\n'),
  )
  return { dir, hidden }
}

test('at the visible target, a change that passes more hidden checks at the same score is kept, and the loop can be done', () => {
  const { dir, hidden } = withUnseenHidden()
  try {
    start({ cwd: dir, sessionId: S, holdoutDir: hidden, allowDirty: true })
    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\n' })
    let result = turn(dir)
    assert.equal(result.continue, true, 'the visible target alone is not done')
    assert.match(result.context, /hidden checks still fail/)
    assert.match(result.context, /keeps the visible score and passes more hidden checks is kept/, 'the agent learns a general fix counts')

    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\ngeneral\n' })
    result = turn(dir)
    assert.equal(result.continue, false)
    assert.match(result.message, /done: the target is reached and hidden checks pass \(1 \/ 1 pass\)/)

    const again = withUnseenHidden()
    try {
      start({ cwd: again.dir, sessionId: S, holdoutDir: again.hidden, allowDirty: true })
      writeFiles(again.dir, { 'out.txt': 'alpha\nbeta\ngamma\n' })
      turn(again.dir)
      writeFiles(again.dir, { 'out.txt': 'alpha\nbeta\ngamma\ngeneral\n' })
      assert.match(check({ cwd: again.dir, sessionId: S }), /the new best, saved/, 'a check saves it too')
    } finally {
      remove(again.dir)
      remove(again.hidden)
    }
  } finally {
    remove(dir)
    remove(hidden)
  }
})

test('a start that fails leaves no half-made loop and keeps hidden checks written inside the tree', () => {
  const dir = scoredProject({
    '.localix-loop.json': JSON.stringify({ goal: 'g', score: { run: 'exit 3', parse: 'regex:x=(\\d+)' }, holdout: { run: 'node "$LOCALIX_LOOP_HOLDOUT/run.mjs"' } }),
    'hidden/run.mjs': "console.log('score: 1 / 1')",
  })
  try {
    assert.throws(() => start({ cwd: dir, sessionId: S, holdoutDir: 'hidden', allowDirty: true }), /scorekeeper does not work yet/)
    assert.equal(read(dir, 'hidden/run.mjs').includes('score: 1 / 1'), true, 'the hidden checks are still where they were written')
    const loops = join(dir, '.git', 'localix-loop', 'loops')
    assert.deepEqual(existsSync(loops) ? readdirSync(loops) : [], [], 'no loop folder is left behind')
    assert.equal(gitOk(dir, ['for-each-ref', 'refs/localix-loop/']).trim(), '', 'no refs are left behind')
  } finally {
    remove(dir)
  }
})
