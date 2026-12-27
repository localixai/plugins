import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { dirtyPaths, restore, snapshot, treeChanges, setRef, gitOk } from '../lib/git.mjs'
import { makeRepo, writeFiles, read, exists, remove } from './helpers.mjs'

function scratch(dir) {
  const path = join(dir, '.git', 'scratch-test')
  mkdirSync(path, { recursive: true })
  return path
}

test('a snapshot is stable and sees untracked files, but not ignored ones', () => {
  const dir = makeRepo({ 'a.txt': 'a', '.gitignore': 'build/\n' })
  try {
    const first = snapshot(dir, scratch(dir))
    assert.equal(snapshot(dir, scratch(dir)), first)
    writeFiles(dir, { 'new.txt': 'n', 'build/out.js': 'x' })
    const second = snapshot(dir, scratch(dir))
    assert.deepEqual(treeChanges(dir, first, second), [{ status: 'A', path: 'new.txt' }])
  } finally {
    remove(dir)
  }
})

test('a snapshot leaves the real index alone', () => {
  const dir = makeRepo({ 'a.txt': 'a' })
  try {
    const before = gitOk(dir, ['ls-files', '--stage'])
    writeFiles(dir, { 'a.txt': 'changed', 'b.txt': 'b' })
    snapshot(dir, scratch(dir))
    assert.equal(gitOk(dir, ['ls-files', '--stage']), before)
  } finally {
    remove(dir)
  }
})

test('restore brings back changed and deleted files and removes added ones', () => {
  const dir = makeRepo({ 'keep.txt': 'one', 'gone.txt': 'two', 'src/deep/x.txt': 'x' })
  try {
    const best = snapshot(dir, scratch(dir))
    writeFiles(dir, { 'keep.txt': 'broken', 'added/new/file.txt': 'junk' })
    remove(join(dir, 'gone.txt'))
    remove(join(dir, 'src'))
    restore(dir, best, scratch(dir))
    assert.equal(read(dir, 'keep.txt'), 'one')
    assert.equal(read(dir, 'gone.txt'), 'two')
    assert.equal(read(dir, 'src/deep/x.txt'), 'x')
    assert.equal(exists(dir, 'added'), false, 'the empty folders an attempt made go too')
    assert.equal(snapshot(dir, scratch(dir)), best)
  } finally {
    remove(dir)
  }
})

test('restore keeps ignored files the attempt wrote (build output, dependencies)', () => {
  const dir = makeRepo({ 'a.txt': 'a', '.gitignore': 'node_modules/\n' })
  try {
    const best = snapshot(dir, scratch(dir))
    writeFiles(dir, { 'node_modules/pkg/index.js': 'x', 'a.txt': 'b' })
    restore(dir, best, scratch(dir))
    assert.equal(exists(dir, 'node_modules/pkg/index.js'), true)
    assert.equal(read(dir, 'a.txt'), 'a')
  } finally {
    remove(dir)
  }
})

test('a ref can hold a tree, so snapshots survive garbage collection', () => {
  const dir = makeRepo({ 'a.txt': 'a' })
  try {
    const tree = snapshot(dir, scratch(dir))
    setRef(dir, 'refs/localix-loop/test/best', tree)
    assert.equal(gitOk(dir, ['rev-parse', 'refs/localix-loop/test/best']).trim(), tree)
    assert.equal(gitOk(dir, ['cat-file', '-t', 'refs/localix-loop/test/best']).trim(), 'tree')
  } finally {
    remove(dir)
  }
})

test('dirtyPaths lists staged, changed and untracked paths', () => {
  const dir = makeRepo({ 'a.txt': 'a' })
  try {
    writeFiles(dir, { 'u.txt': 'u' })
    assert.deepEqual(dirtyPaths(dir).sort(), ['a.txt', 'u.txt'])
  } finally {
    remove(dir)
  }
})

test('a subagent worktree under .claude/worktrees is never snapshotted nor removed by a rollback', () => {
  const dir = makeRepo({ 'out.txt': 'base\n' })
  try {
    gitOk(dir, ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'base'])
    const base = snapshot(dir, scratch(dir))
    gitOk(dir, ['worktree', 'add', '-q', '.claude/worktrees/w', 'HEAD'])
    writeFiles(dir, { '.claude/worktrees/w/candidate.txt': 'a design\n' })
    assert.equal(snapshot(dir, scratch(dir)), base, 'the worktree is not part of the work')
    assert.deepEqual(dirtyPaths(dir).filter((p) => p.startsWith('.claude')), [])
    writeFiles(dir, { 'out.txt': 'changed\n' })
    restore(dir, base, scratch(dir))
    assert.equal(read(dir, 'out.txt'), 'base\n')
    assert.equal(read(dir, '.claude/worktrees/w/candidate.txt'), 'a design\n')
  } finally {
    remove(dir)
  }
})

test('a project that ignores .claude/ still snapshots and rolls back with a subagent worktree in it', () => {
  // Found by the quality bench: git add refuses a pathspec that names an ignored path, so the
  // judge failed on the first iteration after a design subagent made its worktree.
  const dir = makeRepo({ 'out.txt': 'base\n', '.gitignore': '.claude/\n' })
  try {
    gitOk(dir, ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'base'])
    const base = snapshot(dir, scratch(dir))
    gitOk(dir, ['worktree', 'add', '-q', '.claude/worktrees/w', 'HEAD'])
    writeFiles(dir, { '.claude/worktrees/w/candidate.txt': 'a design\n', 'out.txt': 'changed\n' })
    const changed = snapshot(dir, scratch(dir))
    assert.deepEqual(treeChanges(dir, base, changed).map((c) => c.path), ['out.txt'])
    assert.deepEqual(dirtyPaths(dir), ['out.txt'])
    restore(dir, base, scratch(dir))
    assert.equal(read(dir, 'out.txt'), 'base\n')
    assert.equal(read(dir, '.claude/worktrees/w/candidate.txt'), 'a design\n')
  } finally {
    remove(dir)
  }
})

test('a change with the same size and time as the indexed file is still seen (racy git)', () => {
  const dir = makeRepo({ 'a.txt': 'a' })
  try {
    // The person's index holds a.txt stamped at t, and the index itself was written at t: git must
    // compare the content of an entry no older than its index, so a copy of the index must keep t.
    const t = new Date('2026-01-01T00:00:00Z')
    utimesSync(join(dir, 'a.txt'), t, t)
    gitOk(dir, ['add', 'a.txt'])
    const index = join(dir, '.git', 'index')
    utimesSync(index, t, t)
    const before = snapshot(dir, scratch(dir))
    writeFileSync(join(dir, 'a.txt'), 'b')
    utimesSync(join(dir, 'a.txt'), t, t)
    utimesSync(index, t, t)
    assert.notEqual(snapshot(dir, scratch(dir)), before, 'the snapshot missed a change git would see')
  } finally {
    remove(dir)
  }
})
