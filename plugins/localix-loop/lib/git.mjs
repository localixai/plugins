// Git plumbing for the loop: snapshots of the working tree as tree objects, and restoring one.
//
// The loop never commits. A kept version is a tree object (written through a temporary index, so
// the person's own index is never touched) held by a ref under refs/localix-loop/. Rolling back
// writes the best tree's files over the working tree and deletes what the attempt added. No
// commit means no signing prompt and no pre-commit hooks in the middle of an unattended run.

import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, rmSync, readdirSync, rmdirSync, statSync, utimesSync } from 'node:fs'
import { join, dirname, isAbsolute, resolve } from 'node:path'

const MAX_BUFFER = 64 * 1024 * 1024

/** Runs git in `cwd`; never throws on a non-zero exit. */
export function git(cwd, args, { env, input } = {}) {
  const run = spawnSync('git', args, {
    cwd,
    env: { ...process.env, ...env },
    input,
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
  })
  if (run.error) throw run.error
  return { code: run.status ?? 1, stdout: run.stdout ?? '', stderr: run.stderr ?? '' }
}

/** Like `git`, but throws with git's own message when the command fails. */
export function gitOk(cwd, args, options) {
  const run = git(cwd, args, options)
  if (run.code !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${(run.stderr || run.stdout).trim()}`)
  }
  return run.stdout
}

/** The repository's top level for `cwd`, or null outside a repository. */
export function toplevel(cwd) {
  const run = git(cwd, ['rev-parse', '--show-toplevel'])
  return run.code === 0 ? run.stdout.trim() : null
}

/** The common git directory (shared by every worktree), absolute. */
export function commonDir(cwd) {
  const dir = gitOk(cwd, ['rev-parse', '--git-common-dir']).trim()
  return isAbsolute(dir) ? dir : resolve(cwd, dir)
}

// Claude Code puts a subagent's isolated worktree at <repo>/.claude/worktrees/<name>. Those are
// other checkouts, not this tree's work: no snapshot holds them, so no rollback deletes them.
const WORKTREES = '.claude/worktrees'

/**
 * The pathspec that leaves the worktrees out, or none when git ignores them already: `git add`
 * refuses a pathspec that names an ignored path, and a project that ignores `.claude/` is common.
 */
function notWork(cwd) {
  const ignored = git(cwd, ['check-ignore', '-q', '--no-index', WORKTREES]).code === 0
  return ignored ? [] : [`:(exclude)${WORKTREES}`]
}

/** Paths that differ from HEAD, untracked files included (ignored files are not). */
export function dirtyPaths(cwd) {
  const out = gitOk(cwd, ['status', '--porcelain=v1', '-z', '--untracked-files=all', '--', '.', ...notWork(cwd)])
  const paths = []
  const parts = out.split('\0').filter(Boolean)
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i]
    paths.push(entry.slice(3))
    if (entry[0] === 'R' || entry[0] === 'C') i++ // the rename's source follows
  }
  return paths
}

/**
 * Writes the working tree as it stands (tracked and untracked files, ignored ones left out) as
 * a tree object and returns its id. A copy of the real index is the starting point, so only
 * changed files are hashed again; the real index is never written.
 */
export function snapshot(cwd, scratchDir) {
  const tmpIndex = join(scratchDir, `index.${process.pid}.${Date.now()}`)
  const realIndex = resolve(cwd, gitOk(cwd, ['rev-parse', '--git-path', 'index']).trim())
  try {
    if (existsSync(realIndex)) {
      copyFileSync(realIndex, tmpIndex)
      // The copy keeps the index's own time: git re-reads every entry no older than its index
      // ("racy git"), and a copy stamped now would let a same-size edit made then pass unseen.
      const { atime, mtime } = statSync(realIndex)
      utimesSync(tmpIndex, atime, mtime)
    }
    const env = { GIT_INDEX_FILE: tmpIndex }
    gitOk(cwd, ['add', '-A', '--', '.', ...notWork(cwd)], { env })
    return gitOk(cwd, ['write-tree'], { env }).trim()
  } finally {
    rmSync(tmpIndex, { force: true })
  }
}

/** Paths that differ between two trees, with git's status letter (A, M, D, T). */
export function treeChanges(cwd, fromTree, toTree) {
  if (fromTree === toTree) return []
  const out = gitOk(cwd, ['diff-tree', '-r', '-z', '--no-renames', '--name-status', fromTree, toTree])
  const parts = out.split('\0').filter(Boolean)
  const changes = []
  for (let i = 0; i + 1 < parts.length; i += 2) changes.push({ status: parts[i], path: parts[i + 1] })
  return changes
}

/** A short `--stat` of what changed between two trees. */
export function diffStat(cwd, fromTree, toTree) {
  if (fromTree === toTree) return ''
  return git(cwd, ['diff', '--stat=100', '--no-color', fromTree, toTree]).stdout.trim()
}

/**
 * Makes the working tree hold exactly `targetTree` again: files the attempt added are deleted,
 * files it changed or deleted are written back from the target. Ignored files are left alone.
 */
export function restore(cwd, targetTree, scratchDir) {
  const current = snapshot(cwd, scratchDir)
  const changes = treeChanges(cwd, targetTree, current)
  if (changes.length === 0) return []
  const toWrite = []
  for (const { status, path } of changes) {
    if (status === 'A') removeFile(cwd, path)
    else toWrite.push(path)
  }
  if (toWrite.length > 0) {
    const tmpIndex = join(scratchDir, `restore.${process.pid}.${Date.now()}`)
    try {
      const env = { GIT_INDEX_FILE: tmpIndex }
      gitOk(cwd, ['read-tree', targetTree], { env })
      for (const path of toWrite) removeFile(cwd, path, false) // a type change needs the old gone
      gitOk(cwd, ['checkout-index', '-f', '-z', '--stdin'], { env, input: toWrite.join('\0') })
    } finally {
      rmSync(tmpIndex, { force: true })
    }
  }
  return changes
}

function removeFile(cwd, path, pruneDirs = true) {
  const full = join(cwd, path)
  rmSync(full, { force: true, recursive: true })
  if (!pruneDirs) return
  let dir = dirname(full)
  while (dir.startsWith(cwd) && dir !== cwd) {
    try {
      if (readdirSync(dir).length > 0) break
      rmdirSync(dir)
    } catch {
      break
    }
    dir = dirname(dir)
  }
}

/** Points `ref` at an object (a tree here); refs keep the snapshots from garbage collection. */
export function setRef(cwd, ref, id) {
  gitOk(cwd, ['update-ref', ref, id])
}

/** Deletes every ref under `prefix`. */
export function deleteRefs(cwd, prefix) {
  const out = git(cwd, ['for-each-ref', '--format=%(refname)', prefix]).stdout
  for (const ref of out.split('\n').filter(Boolean)) git(cwd, ['update-ref', '-d', ref])
}
