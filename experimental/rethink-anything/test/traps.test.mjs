import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { finish } from '../lib/finish.mjs'
import { switchLine } from '../lib/lines.mjs'
import { journal, openSearch } from '../lib/store.mjs'
import { begin, folder, gain, program, project, tryIt, write } from './helpers.mjs'

/** A search whose input is whatever the test last put into a file outside the repository. */
function withInput(t) {
  const outside = folder(t)
  const next = (value) => write(outside, { next: String(value) })
  next(3)
  const cwd = project(t, {
    scenarios: [{ name: 'square', prepare: `cp ${join(outside, 'next')} "$RETHINK_INPUT/n"`, run: 'sh prog.sh "$(cat "$RETHINK_INPUT/n")"' }],
  })
  begin(t, cwd)
  return { cwd, next }
}

// Right for small numbers only.
const brittle = (cost) => program(cost, 'n < 100 ? n * n : 0')

test('an input that broke a version is asked of every later one', (t) => {
  const { cwd, next } = withInput(t)
  next(500)
  assert.equal(tryIt(cwd, { 'prog.sh': brittle(10) }).verdict, 'wrong')
  next(3)
  const again = tryIt(cwd, { 'prog.sh': `# mended, it says\n${brittle(10)}` })
  assert.equal(again.verdict, 'wrong')
  assert.equal(tryIt(cwd, { 'prog.sh': program(10) }).verdict, 'better')
})

test('a champion caught wrong on a new input loses its place to the last version that is right', (t) => {
  const { cwd, next } = withInput(t)
  tryIt(cwd, { 'prog.sh': program(50) })
  assert.equal(tryIt(cwd, { 'prog.sh': brittle(10) }).verdict, 'better')
  next(500)
  assert.equal(tryIt(cwd, { 'prog.sh': program(40) }).verdict, 'best-wrong')
  assert.equal(gain(cwd), 2)
  assert.equal(journal(openSearch(cwd)).filter((entry) => entry.kind === 'fault').length, 1)
  assert.equal(tryIt(cwd, { 'prog.sh': program(40) }).verdict, 'better')
})

test('a line left with no right version is closed, and the champion is the best of the rest', (t) => {
  const { cwd, next } = withInput(t)
  tryIt(cwd, { 'prog.sh': program(50) })
  switchLine({ cwd, name: 'bold' })
  assert.equal(tryIt(cwd, { 'prog.sh': brittle(10) }).leads, true)
  next(500)
  assert.equal(tryIt(cwd, { 'prog.sh': program(5) }).verdict, 'best-wrong')
  const { state } = openSearch(cwd)
  assert.deepEqual([state.champion, Object.keys(state.lines)], ['main', ['main']])
})

test('the finish never hands over a champion that answers wrong', (t) => {
  const { cwd, next } = withInput(t)
  tryIt(cwd, { 'prog.sh': program(50) })
  tryIt(cwd, { 'prog.sh': brittle(10) })
  next(500)
  const { state } = finish({ cwd, reason: 'by hand' })
  assert.equal(state.lines.main.n, 1)
  assert.equal(state.final.verdict, 'better')
})
