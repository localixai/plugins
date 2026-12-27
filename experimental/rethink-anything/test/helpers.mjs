// Throwaway projects. Their program prints its own `cost:`, so a verdict in these tests depends on
// the code alone and never on how busy the machine is.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { git } from '../lib/git.mjs'
import { attempt } from '../lib/judge.mjs'
import { start } from '../lib/start.mjs'
import { openSearch } from '../lib/store.mjs'

// These verdicts measure nothing real, so test files need not wait for each other or for a search.
process.env.RETHINK_ANYTHING_LOCK = join(tmpdir(), `rethink-anything-test-${process.pid}.lock`)
process.on('exit', () => rmSync(process.env.RETHINK_ANYTHING_LOCK, { force: true }))

/** A program that prints the square of its seed and claims to have cost `cost`. */
export const program = (cost, answer = 'n * n', more = '') => `n=$1\necho $((${answer}))\necho "cost: ${cost}"\n${more}`

export function write(dir, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
}

export const read = (dir, path) => readFileSync(join(dir, path), 'utf8')

/** An empty folder that goes away with the test. */
export function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'rethink-anything-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

const DEFINITION = { goal: 'a cheaper square', score: { line: 'cost', better: 'lower' }, rounds: [3], scenarios: [{ name: 'square', run: 'sh prog.sh {seed}' }] }

export function project(t, config = {}, files = {}) {
  const dir = folder(t)
  git(dir, ['init', '-q'])
  write(dir, { 'prog.sh': program(100), '.gitignore': 'cache/\n', '.rethink.json': JSON.stringify({ ...DEFINITION, ...config }), ...files })
  return dir
}

/** A project with its search open. */
export function opened(t, config, files) {
  const cwd = project(t, config, files)
  begin(t, cwd)
  return cwd
}

/** Opens a search; what it builds outside the project goes away with the test. */
export function begin(t, cwd) {
  const opening = start({ cwd, sessionId: 's' })
  t.after(() => rmSync(opening.search.paths.work, { recursive: true, force: true }))
  return opening
}

/** Writes `files` and has the judge try them. */
export function tryIt(cwd, files, options = {}) {
  write(cwd, files)
  return attempt({ cwd, idea: 'algorithm: a test', ...options }).entry
}

/** The champion's gain over the original, in times, to two digits. */
export function gain(cwd) {
  const { state } = openSearch(cwd)
  return Number(Math.exp(state.lines[state.champion].gain).toFixed(2))
}

/** A worktree of the repository, as a subagent gets it: at an empty commit, without the search's files. */
export function worktree(cwd) {
  const dir = join(cwd, '.claude/worktrees/one')
  mkdirSync(join(cwd, '.claude/worktrees'), { recursive: true })
  const env = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }
  const commit = git(cwd, ['commit-tree', git(cwd, ['mktree'], { input: '' }).trim(), '-m', 'empty'], { env }).trim()
  git(cwd, ['worktree', 'add', '-q', '--detach', dir, commit])
  return dir
}
