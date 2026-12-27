import assert from 'node:assert/strict'
import { test } from 'node:test'
import { back, switchLine } from '../lib/lines.mjs'
import { openSearch } from '../lib/store.mjs'
import { gain, opened, program, read, tryIt, worktree } from './helpers.mjs'

const lead = (cwd) => openSearch(cwd).state.champion

test('a new design may start out worse, grows on its own line, and leads once it is proven better', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(50) })
  assert.equal(switchLine({ cwd, name: 'other' }).created, true)
  const first = tryIt(cwd, { 'prog.sh': program(400) })
  assert.deepEqual([first.verdict, first.kept, first.leads, lead(cwd)], ['first', true, undefined, 'main'])
  assert.equal(tryIt(cwd, { 'prog.sh': program(500) }).verdict, 'worse')
  assert.deepEqual([tryIt(cwd, { 'prog.sh': program(200) }).leads, lead(cwd)], [undefined, 'main'])
  assert.deepEqual([tryIt(cwd, { 'prog.sh': program(20) }).leads, lead(cwd), gain(cwd)], [true, 'other', 5])
  switchLine({ cwd, name: 'main' })
  assert.equal(read(cwd, 'prog.sh'), program(50))
  assert.equal(back({ cwd }).champion, 'other', 'the best version is on another line, and `back` says so')
})

test('a first version that is better already leads at once', (t) => {
  const cwd = opened(t)
  switchLine({ cwd, name: 'fresh', from: 'original' })
  assert.deepEqual([tryIt(cwd, { 'prog.sh': program(25) }).verdict, lead(cwd)], ['better', 'fresh'])
})

test('a wrong first version opens nothing', (t) => {
  const cwd = opened(t)
  switchLine({ cwd, name: 'bad' })
  assert.equal(tryIt(cwd, { 'prog.sh': program(10, 'n') }).kept, false)
  assert.equal(openSearch(cwd).state.lines.bad, undefined)
})

test('a subagent in a worktree of its own works on its own line of the same search', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(60) })
  const other = worktree(cwd)
  switchLine({ cwd: other, name: 'theirs' })
  assert.equal(read(other, 'prog.sh'), program(60))
  assert.equal(tryIt(other, { 'prog.sh': program(30) }).line, 'theirs')
  assert.equal(tryIt(cwd, { 'prog.sh': program(50) }).line, 'main')
  assert.equal(lead(cwd), 'theirs')
})
