// Machines stumble and programs waver. Neither may take a good version's place, nor give one to a bad.

import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { finish } from '../lib/finish.mjs'
import { switchLine } from '../lib/lines.mjs'
import { report } from '../lib/report.mjs'
import { journal, openSearch } from '../lib/store.mjs'
import { folder, gain, opened, program, read, tryIt, write } from './helpers.mjs'

/** A program that fails once for every time the test puts the file `trip` there. */
const stumbling = (trip, cost) => `if [ -f ${trip} ]; then rm ${trip}; exit 137; fi\n${program(cost)}`

test('a champion that fails once keeps its place; the stumble is noted', (t) => {
  const outside = folder(t)
  const trip = join(outside, 'trip')
  const cwd = opened(t)
  assert.equal(tryIt(cwd, { 'prog.sh': stumbling(trip, 50) }).verdict, 'better')
  write(outside, { trip: '' })
  assert.equal(tryIt(cwd, { 'prog.sh': program(80) }).verdict, 'worse')
  assert.equal(existsSync(trip), false)
  assert.equal(gain(cwd), 2)
  assert.equal(journal(openSearch(cwd)).filter((entry) => entry.kind === 'stumble').length, 1)
})

test('a candidate that fails once is not kept, sets no trap and may be tried again', (t) => {
  const outside = folder(t)
  const cwd = opened(t)
  write(outside, { trip: '' })
  const files = { 'prog.sh': stumbling(join(outside, 'trip'), 50) }
  assert.equal(tryIt(cwd, files).verdict, 'flaky')
  const { state } = openSearch(cwd)
  assert.deepEqual([state.traps.length, state.dry], [0, 0])
  assert.equal(tryIt(cwd, files).verdict, 'better')
})

test('a few rounds that agree by luck prove nothing', (t) => {
  // It costs 50 six times, the unscored run and five rounds, and then 150.
  const count = join(folder(t), 'count')
  const wavering = `echo . >> ${count}\n[ "$(wc -l < ${count})" -gt 6 ] && cost=150 || cost=50\necho $(($1 * $1))\necho "cost: $cost"\n`
  const cwd = opened(t, { rounds: [5, 10] })
  assert.equal(tryIt(cwd, { 'prog.sh': wavering }).kept, false)
})

test('a refused version costs no patience', (t) => {
  const cwd = opened(t, { protect: ['bench'] })
  tryIt(cwd, { 'bench/x': '1' })
  assert.equal(openSearch(cwd).state.dry, 0)
})

test('a version that falls behind in the last race gives way to the one before it', (t) => {
  const outside = folder(t)
  const cost = join(outside, 'cost')
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(50) })
  tryIt(cwd, { 'prog.sh': `echo $(($1 * $1))\necho "cost: $(cat ${cost} 2>/dev/null || echo 20)"\n` })
  assert.equal(gain(cwd), 5)
  write(outside, { cost: '300' })
  const search = finish({ cwd, reason: 'by hand' })
  assert.equal(read(cwd, 'prog.sh'), program(50))
  assert.match(report(search), /\*\*2\.00× better[^]*Version 2 of line main was kept and fell later: the last race against the original said worse/)
})

test('a gain the last race cannot confirm is not handed over, and the report says where it is', (t) => {
  const outside = folder(t)
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': `echo $(($1 * $1))\necho "cost: $(cat ${join(outside, 'cost')} 2>/dev/null || echo 20)"\n` })
  write(outside, { cost: '100' })
  const text = report(finish({ cwd, reason: 'by hand' }))
  assert.equal(read(cwd, 'prog.sh'), program(100))
  assert.match(text, /did not confirm a gain: 1\.000×.*The best version: `git restore/)
})

test('a line that never proved itself does not inherit the lead', (t) => {
  const two = (a, b, right = '$1') => `echo ${right}\n[ "$2" = a ] && echo "cost: ${a}" || echo "cost: ${b}"\n`
  const outside = folder(t)
  const lie = join(outside, 'lie')
  const scenarios = ['a', 'b'].map((name) => ({ name, run: `sh prog.sh {seed} ${name}` }))
  const cwd = opened(t, { scenarios }, { 'prog.sh': two(100, 100) })
  switchLine({ cwd, name: 'lop' })
  assert.equal(tryIt(cwd, { 'prog.sh': two(10, 200) }).verdict, 'first')
  switchLine({ cwd, name: 'main' })
  assert.equal(tryIt(cwd, { 'prog.sh': two(50, 50, `$([ -f ${lie} ] && echo 0 || echo $1)`) }).leads, true)
  write(outside, { lie: '' })
  assert.equal(tryIt(cwd, { 'prog.sh': two(40, 40) }).verdict, 'best-wrong')
  const { state } = openSearch(cwd)
  assert.deepEqual([state.champion, state.lines.main.n], ['main', 0])
})
