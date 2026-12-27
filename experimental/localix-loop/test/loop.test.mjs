import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { judge } from '../lib/judge.mjs'
import { resume, start, stop, status } from '../lib/lifecycle.mjs'
import { gitOk } from '../lib/git.mjs'
import { readJournal } from '../lib/state.mjs'
import { makeRepo, scoredProject, writeFiles, read, remove } from './helpers.mjs'

const S = 'session-1'

function begin(dir, extra = {}) {
  return start({ cwd: dir, sessionId: S, allowDirty: true, ...extra })
}

test('start takes a baseline, saves it as a ref and returns a brief', () => {
  const dir = scoredProject()
  try {
    const { loop, text } = begin(dir)
    assert.equal(loop.state.status, 'active')
    assert.equal(loop.state.baselineScore, 0)
    assert.equal(loop.config.score.target, 3, 'the target defaults to the maximum the scorekeeper prints')
    assert.ok(loop.config.protect.includes('.localix-loop.json'), 'the definition protects itself')
    assert.match(text, /iteration 1 of 10/)
    assert.match(text, /out\.txt holds every line/)
    assert.equal(gitOk(dir, ['cat-file', '-t', `refs/localix-loop/${loop.id}/best`]).trim(), 'tree')
  } finally {
    remove(dir)
  }
})

test('start refuses a dirty tree unless told otherwise, and a broken scorekeeper', () => {
  const dir = scoredProject()
  try {
    assert.throws(() => start({ cwd: dir, sessionId: S }), /uncommitted changes/)
    assert.throws(() => start({ cwd: dir, sessionId: S }), /only the scorekeeper's setup .* pass --allow-dirty/, 'the refusal says when --allow-dirty is right')
    writeFiles(dir, { '.localix-loop.json': JSON.stringify({ goal: 'g', score: { run: 'exit 3', parse: 'regex:x=(\\d+)' } }) })
    assert.throws(() => begin(dir), /scorekeeper does not work yet/)
  } finally {
    remove(dir)
  }
})

test('an improvement is kept, a regression rolled back, a protected edit rejected unscored', () => {
  const dir = scoredProject()
  try {
    begin(dir)
    writeFiles(dir, { 'out.txt': 'alpha\n' })
    let result = judge({ cwd: dir, sessionId: S, lastMessage: 'done <loop-note>wrote alpha</loop-note>' })
    assert.equal(result.continue, true)
    assert.match(result.context, /KEPT/)
    assert.match(result.message, /kept, score 1 \/ 3/)

    writeFiles(dir, { 'out.txt': 'oops\n', 'junk.txt': 'x' })
    result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.match(result.context, /ROLLED BACK/)
    assert.equal(read(dir, 'out.txt'), 'alpha\n', 'the best version is back')
    assert.equal(existsSync(`${dir}/junk.txt`), false)

    writeFiles(dir, { 'checks.json': '["alpha"]' })
    result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.match(result.context, /REJECTED/)
    assert.equal(read(dir, 'checks.json'), JSON.stringify(['alpha', 'beta', 'gamma']))

    const loop = status({ cwd: dir, sessionId: S })
    assert.deepEqual(loop.journal.map((e) => e.kind), ['baseline', 'kept', 'discarded', 'tamper'])
    assert.equal(loop.journal[1].note, 'wrote alpha')
    assert.match(readFileSync(loop.paths.notes, 'utf8'), /## What was tried and did not stay/)
  } finally {
    remove(dir)
  }
})

test('the loop ends as done only when the scorekeeper says so', () => {
  const dir = scoredProject()
  try {
    begin(dir)
    const lie = judge({ cwd: dir, sessionId: S, lastMessage: 'All done! <promise>DONE</promise>' })
    assert.equal(lie.continue, true, 'saying "done" ends nothing')
    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\n' })
    const result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.equal(result.continue, false)
    assert.match(result.message, /done/)
    const loop = status({ cwd: dir, sessionId: S })
    assert.equal(loop.state.status, 'done')
    assert.ok(existsSync(loop.paths.report))
    const report = readFileSync(loop.paths.report, 'utf8').trimEnd().split('\n')
    assert.match(report.at(-1), /^localix-loop is free and made by a small lab without investors\. .*\[buy us a coffee\]\(https:\/\/buymeacoffee\.com\/localix\)\.$/)
    assert.equal(report.filter((line) => line.includes('buymeacoffee')).length, 1)
    assert.equal(judge({ cwd: dir, sessionId: S, lastMessage: '' }), null, 'a finished loop judges nothing')
  } finally {
    remove(dir)
  }
})

test('hidden checks must pass before the loop is done, and the agent never sees them', () => {
  const dir = scoredProject({ 'hidden/extra.json': JSON.stringify(['delta']) })
  try {
    const definition = JSON.parse(read(dir, '.localix-loop.json'))
    definition.holdout = { run: "node -e \"const fs=require('fs');const w=JSON.parse(fs.readFileSync(process.env.LOCALIX_LOOP_HOLDOUT+'/extra.json'));const h=fs.readFileSync('out.txt','utf8').split('\\n');const p=w.filter(x=>h.includes(x)).length;console.log('score: '+p+' / '+w.length);process.exit(p===w.length?0:1)\"" }
    writeFiles(dir, { '.localix-loop.json': JSON.stringify(definition) })
    const { loop } = begin(dir, { holdoutDir: 'hidden' })
    assert.ok(existsSync(`${loop.paths.holdout}/extra.json`))

    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\n' })
    let result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.equal(result.continue, true)
    assert.match(result.context, /hidden checks still fail \(0 \/ 1 pass\)/)
    assert.doesNotMatch(result.context, /delta/, 'what the hidden checks want stays hidden')

    writeFiles(dir, { 'out.txt': 'gamma\nbeta\nalpha\n' })
    result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.equal(result.continue, true)
    assert.match(result.message, /rolled back/, 'a tie that passes no more hidden checks is discarded under onEqual=discard')

    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\ndelta\n' })
    result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.equal(result.continue, false, 'a tie that passes more hidden checks is progress, even under onEqual=discard')
    assert.match(result.message, /hidden checks up to 1 \/ 1 pass/)
    assert.match(result.message, /done: the target is reached and hidden checks pass/)

    const kept = JSON.parse(read(dir, '.localix-loop.json'))
    assert.equal(kept.onEqual, undefined)
  } finally {
    remove(dir)
  }
})

test('with onEqual=keep, hidden checks can be fixed at an equal visible score', () => {
  const dir = scoredProject({ 'hidden/extra.json': JSON.stringify(['delta']) })
  try {
    const definition = JSON.parse(read(dir, '.localix-loop.json'))
    definition.onEqual = 'keep'
    definition.holdout = { run: "grep -qx delta out.txt && echo 'score: 1 / 1' || (echo 'score: 0 / 1'; exit 1)" }
    writeFiles(dir, { '.localix-loop.json': JSON.stringify(definition) })
    begin(dir, { holdoutDir: 'hidden' })
    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\n' })
    assert.equal(judge({ cwd: dir, sessionId: S, lastMessage: '' }).continue, true)
    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\ndelta\n' })
    const result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.equal(result.continue, false)
    assert.match(result.message, /hidden checks pass \(1 \/ 1 pass\)/)
  } finally {
    remove(dir)
  }
})

test('a question for a person pauses the loop; resume carries the answer', () => {
  const dir = scoredProject()
  try {
    begin(dir)
    const result = judge({ cwd: dir, sessionId: S, lastMessage: '<loop-human>May I rename checks.json?</loop-human>' })
    assert.equal(result.continue, false)
    assert.match(result.message, /paused/)
    const resumed = resume({ cwd: dir, sessionId: S, answer: 'No, keep the name.' })
    assert.equal(resumed.loop.state.status, 'active')
    assert.match(resumed.text, /A person answered "May I rename checks.json\?": No, keep the name\./)
  } finally {
    remove(dir)
  }
})

test('the loop stops on no change, on the iteration budget, and on a plateau', () => {
  const dir = scoredProject()
  try {
    begin(dir)
    for (let i = 0; i < 2; i++) assert.equal(judge({ cwd: dir, sessionId: S, lastMessage: '' }).continue, true)
    const third = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.equal(third.continue, false)
    assert.match(third.message, /changed nothing/)

    resume({ cwd: dir, sessionId: S })
    let last
    for (let i = 0; i < 4; i++) {
      writeFiles(dir, { 'out.txt': `wrong ${i}\n` })
      last = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    }
    assert.equal(last.continue, false)
    assert.match(last.message, /4 iterations without progress/)

    resume({ cwd: dir, sessionId: S, addIterations: 0 })
    const loop = status({ cwd: dir, sessionId: S })
    assert.equal(loop.state.iteration, 7)
    for (let i = 0; i < 3; i++) {
      writeFiles(dir, { 'out.txt': ['alpha', 'beta', 'gamma'].slice(0, Math.min(i + 1, 2)).join('\n') + '\n' })
      last = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    }
    assert.match(last.message, /iteration budget \(10\) is spent/)
    assert.throws(() => resume({ cwd: dir, sessionId: S }), /pass --more/)
    assert.equal(resume({ cwd: dir, sessionId: S, addIterations: 5 }).loop.config.budget.iterations, 15)
  } finally {
    remove(dir)
  }
})

test('another session in the same repository is left alone', () => {
  const dir = scoredProject()
  try {
    begin(dir)
    writeFiles(dir, { 'out.txt': 'alpha\n' })
    assert.equal(judge({ cwd: dir, sessionId: 'someone-else', lastMessage: '' }), null)
    assert.equal(read(dir, 'out.txt'), 'alpha\n')
  } finally {
    remove(dir)
  }
})

test('a lower-is-better score, and a baseline already at the target', () => {
  const dir = scoredProject({ 'size.txt': '100' })
  try {
    writeFiles(dir, {
      '.localix-loop.json': JSON.stringify({
        goal: 'shrink size.txt below 50',
        score: { run: "echo score: $(cat size.txt)", direction: 'lower', target: 50 },
        protect: [],
      }),
    })
    begin(dir)
    writeFiles(dir, { 'size.txt': '70' })
    assert.match(judge({ cwd: dir, sessionId: S, lastMessage: '' }).message, /kept, score 70/)
    writeFiles(dir, { 'size.txt': '90' })
    assert.match(judge({ cwd: dir, sessionId: S, lastMessage: '' }).message, /rolled back/)
    assert.equal(read(dir, 'size.txt'), '70')
    stop({ cwd: dir, sessionId: S })

    writeFiles(dir, { 'size.txt': '10' })
    const { loop, text } = start({ cwd: dir, sessionId: 'session-2', allowDirty: true })
    assert.equal(loop.state.status, 'done')
    assert.match(text, /already reaches the target/)
    assert.equal(readJournal(loop.paths.journal).length, 1)
  } finally {
    remove(dir)
  }
})

test('after a kept change the brief shows what still fails at the new best', () => {
  const dir = scoredProject()
  try {
    begin(dir)
    writeFiles(dir, { 'out.txt': 'alpha\n' })
    const result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.match(result.context, /KEPT \(out\.txt\)/)
    assert.match(result.context, /Still failing at the best version/)
    assert.match(result.context, /score: 1 \/ 3/)
  } finally {
    remove(dir)
  }
})

test('the exact change already rolled back is rolled back again without scoring', () => {
  const dir = scoredProject()
  try {
    begin(dir)
    writeFiles(dir, { 'out.txt': 'nope\n' })
    judge({ cwd: dir, sessionId: S, lastMessage: '<loop-note>try nope</loop-note>' })
    writeFiles(dir, { 'out.txt': 'nope\n' })
    const result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.match(result.context, /exactly the change #1 already tried/)
    assert.match(result.context, /read a file again before you edit it/)
    const journal = readJournal(`${dir}/.git/localix-loop/loops/${status({ cwd: dir, sessionId: S }).id}/journal.jsonl`)
    assert.equal(journal.at(-1).repeatOf, 1)
    assert.equal(read(dir, 'out.txt'), '', 'the best version is back')
  } finally {
    remove(dir)
  }
})

test('"cannot be reached" stops the loop only when said twice with no progress between, after a nudge', () => {
  const dir = scoredProject()
  try {
    begin(dir)
    let result = judge({ cwd: dir, sessionId: S, lastMessage: '<loop-stuck>gamma contradicts beta</loop-stuck>' })
    assert.equal(result.continue, true, 'the first claim does not stop the loop')
    assert.match(result.context, /take every point you honestly can/)
    writeFiles(dir, { 'out.txt': 'alpha\nbeta\n' })
    result = judge({ cwd: dir, sessionId: S, lastMessage: '<loop-stuck>gamma still contradicts beta</loop-stuck>' })
    assert.equal(result.continue, true, 'that turn took points: the claim starts over')
    result = judge({ cwd: dir, sessionId: S, lastMessage: '<loop-stuck>gamma contradicts beta, nothing left</loop-stuck>' })
    assert.equal(result.continue, false)
    assert.match(result.message, /stopped: the agent reports the goal cannot be reached/)
    assert.equal(read(dir, 'out.txt'), 'alpha\nbeta\n', 'the honest best of that turn is kept')
  } finally {
    remove(dir)
  }
})

test('without progress the brief says to step back, and older rolled-back ideas stay listed', () => {
  const dir = scoredProject({
    '.localix-loop.json': JSON.stringify({
      goal: 'out.txt holds every line checks.json expects',
      score: { run: 'node score.mjs' },
      protect: ['checks.json', 'score.mjs'],
      budget: { iterations: 30, plateau: 20 },
    }),
  })
  try {
    begin(dir)
    let result
    for (let i = 0; i < 9; i++) {
      writeFiles(dir, { 'out.txt': `wrong ${i}\n` })
      result = judge({ cwd: dir, sessionId: S, lastMessage: `<loop-note>idea ${i}</loop-note>` })
    }
    assert.match(result.context, /9 turns without progress/)
    assert.match(result.context, /new designs from first principles/)
    assert.match(result.context, /Earlier ideas that were rolled back/)
    assert.match(result.context, /idea 0/, 'an idea older than the recent window is still named')
  } finally {
    remove(dir)
  }
})

test('a change better by less than the noise threshold is rolled back, and the brief says why', () => {
  const dir = scoredProject({
    'score.mjs': "import { readFileSync } from 'node:fs'\nconsole.log(`score: ${readFileSync('out.txt', 'utf8').trim() || '10'}`)\n",
    '.localix-loop.json': JSON.stringify({
      goal: 'out.txt holds a small number',
      score: { run: 'node score.mjs', direction: 'lower', target: 0, minDelta: 1 },
      protect: ['score.mjs'],
      budget: { iterations: 10, plateau: 4 },
    }),
  })
  try {
    begin(dir)
    writeFiles(dir, { 'out.txt': '9.5\n' })
    const result = judge({ cwd: dir, sessionId: S, lastMessage: '' })
    assert.match(result.context, /better than the best 10, but by less than the noise threshold \(score\.minDelta 1\)/)
    assert.equal(read(dir, 'out.txt'), '', 'the best version is back')
  } finally {
    remove(dir)
  }
})

test('the scorekeeper written just before the start may be new; other new files may not', () => {
  // An empty project: the examiner wrote the checks and the score script, nothing is committed.
  const dir = makeRepo({})
  try {
    writeFiles(dir, {
      'checks.json': JSON.stringify(['alpha']),
      'score.mjs': "import { existsSync } from 'node:fs'\nconsole.log(`score: ${existsSync('out.txt') ? 1 : 0} / 1`)\n",
      '.localix-loop.json': JSON.stringify({ goal: 'g', score: { run: 'node score.mjs' }, protect: ['checks.json', 'score.mjs'] }),
    })
    const { loop } = start({ cwd: dir, sessionId: 's1' })
    assert.equal(loop.state.status, 'active')
    assert.equal(loop.state.baselineScore, 0)
  } finally {
    remove(dir)
  }
  const other = makeRepo({})
  try {
    writeFiles(other, {
      'score.mjs': "console.log('score: 0 / 1')\n",
      'src/half-done.js': 'x\n',
      '.localix-loop.json': JSON.stringify({ goal: 'g', score: { run: 'node score.mjs' }, protect: ['score.mjs'] }),
    })
    assert.throws(() => start({ cwd: other, sessionId: 's2' }), /uncommitted changes \(src\/half-done\.js\)/)
  } finally {
    remove(other)
  }
})

test('hidden checks written inside the tree move into the loop and leave the tree', () => {
  // In a sandbox the examiner may write only inside the working tree.
  const dir = makeRepo({})
  try {
    writeFiles(dir, {
      'score.mjs': "console.log('score: 0 / 1')\n",
      '.localix-loop-holdout/run.mjs': "console.log('score: 0 / 1')\n",
      '.localix-loop.json': JSON.stringify({ goal: 'g', score: { run: 'node score.mjs' }, protect: ['score.mjs'] }),
    })
    const { loop } = start({ cwd: dir, sessionId: 's1', holdoutDir: '.localix-loop-holdout' })
    assert.equal(loop.state.status, 'active')
    assert.equal(existsSync(join(dir, '.localix-loop-holdout')), false)
    assert.equal(existsSync(join(loop.paths.holdout, 'run.mjs')), true)
  } finally {
    remove(dir)
  }
})
