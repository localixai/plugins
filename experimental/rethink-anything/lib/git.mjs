// Git, as storage for versions. A version is a tree object taken through a temporary index: nothing
// is ever committed, and the person's index, branch and hooks stay untouched.

import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, rmdirSync, rmSync, statSync, utimesSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

const MAX_BUFFER = 256 * 1024 * 1024

export const REFS = 'refs/rethink-anything'

function call(cwd, args, { env, input } = {}) {
  const run = spawnSync('git', args, { cwd, env: { ...process.env, ...env }, input, encoding: 'utf8', maxBuffer: MAX_BUFFER })
  if (run.error) throw run.error
  return run
}

/** Runs git and throws with its own message when it fails. */
export function git(cwd, args, options) {
  const run = call(cwd, args, options)
  if (run.status !== 0) throw new Error(`git ${args[0]} failed: ${(run.stderr || run.stdout).trim()}`)
  return run.stdout
}

const names = (out) => out.split('\0').filter(Boolean)

/** The working tree's top for `cwd`, or null outside a repository. */
export function toplevel(cwd) {
  const run = call(cwd, ['rev-parse', '--show-toplevel'])
  return run.status === 0 ? run.stdout.trim() : null
}

/** The git directory every worktree of the repository shares, absolute. */
export function commonDir(cwd) {
  const dir = git(cwd, ['rev-parse', '--git-common-dir']).trim()
  return isAbsolute(dir) ? dir : resolve(cwd, dir)
}

/** The git directory of this one worktree, absolute. */
export const ownDir = (cwd) => git(cwd, ['rev-parse', '--absolute-git-dir']).trim()

/** The working tree as a tree id: tracked and new files, never the ignored ones. */
export function snapshot(top, scratch) {
  mkdirSync(scratch, { recursive: true })
  const index = join(scratch, `index.${process.pid}`)
  const real = resolve(top, git(top, ['rev-parse', '--git-path', 'index']).trim())
  try {
    if (existsSync(real)) {
      copyFileSync(real, index)
      // Git re-reads entries no older than their index: a copy stamped now would hide a late edit.
      const { atime, mtime } = statSync(real)
      utimesSync(index, atime, mtime)
    }
    const env = { GIT_INDEX_FILE: index }
    addAll(top, env)
    // Worktrees of subagents are other checkouts, not this version's files.
    git(top, ['rm', '-r', '-f', '-q', '--cached', '--ignore-unmatch', '--', '.claude/worktrees'], { env })
    return git(top, ['write-tree'], { env }).trim()
  } finally {
    rmSync(index, { force: true })
  }
}

/** Stages everything. A repository inside this one that has no commit yet cannot be recorded: it is left out. */
function addAll(top, env) {
  const without = []
  while (true) {
    const paths = ['.', ...without.map((path) => `:(exclude,literal)${path}`)]
    const run = call(top, ['-c', 'advice.addEmbeddedRepo=false', 'add', '-A', '--', ...paths], { env: { ...env, LC_ALL: 'C' } })
    if (run.status === 0) return
    const [, empty] = /'(.+?)\/?' does not have a commit checked out/.exec(run.stderr) ?? []
    if (!empty || without.includes(empty)) throw new Error(`git add failed: ${run.stderr.trim()}`)
    without.push(empty)
  }
}

/** What differs between two trees: `{ path, from, to }`, git's modes, '000000' where there is nothing. */
function changes(top, from, to) {
  if (from === to) return []
  const fields = names(git(top, ['diff-tree', '-r', '-z', '--no-renames', '--raw', from, to]))
  const found = []
  for (let i = 0; i < fields.length; i += 2) {
    const [before, after] = fields[i].slice(1).split(' ')
    found.push({ path: fields[i + 1], from: before, to: after })
  }
  return found
}

/** The paths that differ between two trees. */
export const changedPaths = (top, from, to) => changes(top, from, to).map((change) => change.path)

/** Lines added minus lines removed from one tree to another: how much longer the code became. */
export function growth(top, from, to) {
  let lines = 0
  for (const row of git(top, ['diff-tree', '-r', '--no-renames', '--numstat', from, to]).split('\n')) {
    const [added, removed] = row.split('\t')
    if (added !== undefined && removed !== undefined && added !== '-') lines += Number(added) - Number(removed)
  }
  return lines
}

const NOTHING = '000000'
const REPOSITORY = '160000'

/**
 * Brings the working tree to `tree`: all of it, or only the paths in `only`. Returns the paths it
 * changed. It never touches a repository inside this one, and never removes what the tree's own rules
 * ignore: a version that forgot to ignore a file of secrets must not cost the person that file.
 */
export function restore(top, tree, scratch, only) {
  const found = changes(top, snapshot(top, scratch), tree).filter(({ path, from, to }) => from !== REPOSITORY && to !== REPOSITORY && (!only || only.has(path)))
  const written = found.filter(({ to }) => to !== NOTHING).map(({ path }) => path)
  if (written.length) {
    const index = join(scratch, `restore.${process.pid}`)
    try {
      const env = { GIT_INDEX_FILE: index }
      git(top, ['read-tree', tree], { env })
      git(top, ['checkout-index', '-f', '-z', '--stdin'], { env, input: written.join('\0') })
    } finally {
      rmSync(index, { force: true })
    }
  }
  // Now the tree's own ignore rules are in place.
  const surplus = found.filter(({ to }) => to === NOTHING).map(({ path }) => path)
  const ignored = new Set(surplus.length ? names(call(top, ['check-ignore', '-z', '--stdin'], { input: surplus.join('\0') }).stdout) : [])
  const removed = surplus.filter((path) => !ignored.has(path))
  for (const path of removed) remove(top, path)
  return [...written, ...removed]
}

/** Removes a file, and the folders it leaves empty. */
function remove(top, path) {
  rmSync(join(top, path), { force: true })
  try {
    for (let dir = dirname(path); dir !== '.'; dir = dirname(dir)) rmdirSync(join(top, dir))
  } catch {
    // the first folder that still holds something ends it
  }
}

/** Names a tree so git never collects it. */
export function setRef(top, name, tree) {
  git(top, ['update-ref', `${REFS}/${name}`, tree])
}

// Lanes: checkouts with an index of their own, anywhere on the disk.

const laneEnv = (top, dir, index) => ({ GIT_DIR: commonDir(top), GIT_WORK_TREE: dir, GIT_INDEX_FILE: index })

/** Makes `dir` hold `tree`. Only files that differ are written: an incremental build stays incremental. */
export function checkout(top, tree, dir, index) {
  git(top, ['read-tree', '--reset', '-u', tree], { env: laneEnv(top, dir, index) })
}

/** Takes the tracked files as they are now, after a build, for what the lane should hold. */
export function acceptTracked(top, dir, index) {
  git(dir, ['add', '-u', '--', '.'], { env: laneEnv(top, dir, index) })
}

/** What differs from what the lane should hold: `untracked` (a wholly new folder once) and `changed`. */
export function strayed(top, dir, index) {
  const out = names(git(dir, ['ls-files', '-z', '-t', '--others', '--modified', '--directory'], { env: laneEnv(top, dir, index) }))
  const tagged = (tag) => out.filter((line) => line.startsWith(`${tag} `)).map((line) => line.slice(2).replace(/\/$/, ''))
  return { untracked: tagged('?'), changed: tagged('C') }
}

/** Writes tracked files of the lane as they should be. */
export function mend(top, dir, index, paths) {
  if (paths.length) git(dir, ['checkout-index', '-f', '-z', '--stdin'], { env: laneEnv(top, dir, index), input: paths.join('\0') })
}
