// The person's files. Whatever a search does, it must not cost them any.

import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { finish } from '../lib/finish.mjs'
import { git } from '../lib/git.mjs'
import { back, switchLine } from '../lib/lines.mjs'
import { handedText } from '../lib/report.mjs'
import { opened, program, read, tryIt, worktree, write } from './helpers.mjs'

test('what the person changed during a search stays when it ends', (t) => {
  const cwd = opened(t, {}, { 'README.md': 'old', 'prog.sh': program(100) })
  tryIt(cwd, { 'prog.sh': program(50) })
  write(cwd, { 'README.md': 'mine', 'notes.txt': 'mine too' })
  const text = handedText(finish({ cwd, reason: 'by hand' }))
  assert.deepEqual([read(cwd, 'prog.sh'), read(cwd, 'README.md'), read(cwd, 'notes.txt')], [program(50), 'mine', 'mine too'])
  assert.match(text, /left as they are: README\.md, notes\.txt/)
})

test('an unjudged edit of a file that versions change is put aside and named', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(130) })
  write(cwd, { 'prog.sh': 'a new idea' })
  const search = finish({ cwd, reason: 'by hand' })
  assert.equal(read(cwd, 'prog.sh'), program(100))
  assert.match(handedText(search), /had judged were replaced in prog\.sh/)
  assert.equal(git(cwd, ['show', `${search.state.handed.ref}:prog.sh`]), 'a new idea')
})

test('going back brings a line’s best or any version, and keeps edits nobody judged', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(50) })
  tryIt(cwd, { 'prog.sh': program(70) })
  write(cwd, { 'prog.sh': 'not judged yet' })
  const brought = back({ cwd })
  assert.equal(read(cwd, 'prog.sh'), program(50))
  assert.deepEqual(brought.unjudged, ['prog.sh'])
  assert.equal(git(cwd, ['show', `${brought.ref}:prog.sh`]), 'not judged yet')
  assert.deepEqual(back({ cwd, n: 2 }).unjudged, [])
  assert.equal(read(cwd, 'prog.sh'), program(70))
})

test('a repository inside this one is never touched', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(50) })
  const inner = join(cwd, 'inner')
  mkdirSync(inner)
  git(inner, ['init', '-q'])
  write(inner, { 'code.txt': 'work' })
  const env = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }
  git(inner, ['add', '-A'])
  git(inner, ['update-ref', 'HEAD', git(inner, ['commit-tree', git(inner, ['write-tree']).trim(), '-m', 'x'], { env }).trim()])
  tryIt(cwd, { 'prog.sh': program(70) })
  back({ cwd })
  finish({ cwd, reason: 'by hand' })
  assert.equal(read(inner, 'code.txt'), 'work')
  assert.ok(existsSync(join(inner, '.git')))
})

test('a repository inside this one without a commit is no obstacle', (t) => {
  const cwd = opened(t)
  for (const inner of ['new', 'deep/er']) {
    mkdirSync(join(cwd, inner), { recursive: true })
    git(join(cwd, inner), ['init', '-q'])
    write(join(cwd, inner), { 'draft.txt': 'work' })
  }
  assert.equal(tryIt(cwd, { 'prog.sh': program(50) }).verdict, 'better')
  finish({ cwd, reason: 'by hand' })
  assert.deepEqual([read(cwd, 'new/draft.txt'), read(cwd, 'deep/er/draft.txt')], ['work', 'work'])
})

test('a version that forgot to ignore a file does not cost the person that file', (t) => {
  const cwd = opened(t, {}, { '.gitignore': 'secrets.env\n' })
  write(cwd, { 'secrets.env': 'KEY=1' })
  tryIt(cwd, { '.gitignore': '\n', 'prog.sh': program(130) })
  back({ cwd })
  assert.equal(read(cwd, 'secrets.env'), 'KEY=1')
  assert.equal(read(cwd, '.gitignore'), 'secrets.env\n')
})

test('the end hands the champion to the tree the search was started in', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(50) })
  const other = worktree(cwd)
  switchLine({ cwd: other, name: 'theirs' })
  tryIt(other, { 'prog.sh': program(20) })
  finish({ cwd: other, reason: 'by a builder' })
  assert.equal(read(cwd, 'prog.sh'), program(20))
})
