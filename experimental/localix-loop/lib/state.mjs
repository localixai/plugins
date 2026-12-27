// Where a loop keeps its state, and reading and writing it.
//
// Everything lives under <git common dir>/localix-loop/: outside the working tree (so it is in
// no snapshot and the agent's edits cannot reach it by accident), shared by every worktree, and
// gone with the repository. One folder per loop under loops/<id>/, and one pointer per session
// under sessions/<session id> naming the loop that session runs.

import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { commonDir } from './git.mjs'

export const STATE_DIR_NAME = 'localix-loop'

/** <git common dir>/localix-loop for the repository holding `cwd`. */
export function rootDir(cwd) {
  return join(commonDir(cwd), STATE_DIR_NAME)
}

export function loopDir(cwd, id) {
  return join(rootDir(cwd), 'loops', id)
}

/** A readable, sortable, unique id: 20261117-0412-fix-login-bug. */
export function newId(goal, now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const slug = goal
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/, '')
  return slug ? `${stamp}-${slug}` : stamp
}

export function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

/** Writes through a temporary file and a rename, so a reader never sees half a file. */
export function writeAtomic(path, text) {
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, text)
  renameSync(tmp, path)
}

export function writeJson(path, value) {
  writeAtomic(path, `${JSON.stringify(value, null, 2)}\n`)
}

/** A loop's files. */
export function files(dir) {
  return {
    dir,
    config: join(dir, 'config.json'),
    state: join(dir, 'state.json'),
    journal: join(dir, 'journal.jsonl'),
    notes: join(dir, 'NOTES.md'),
    ui: join(dir, 'ui.json'),
    report: join(dir, 'REPORT.md'),
    holdout: join(dir, 'holdout'),
    scratch: join(dir, 'scratch'),
  }
}

/** Makes a new loop's folder; an id already taken gets a suffix. Returns `{ id, paths }`. */
export function createLoop(cwd, wantedId) {
  let id = wantedId
  for (let i = 2; existsSync(loopDir(cwd, id)); i++) id = `${wantedId}-${i}`
  const paths = files(loopDir(cwd, id))
  mkdirSync(paths.scratch, { recursive: true })
  return { id, paths }
}

export function appendJournal(path, entry) {
  appendFileSync(path, `${JSON.stringify(entry)}\n`)
}

/** The journal's entries, oldest first; a torn last line is skipped. */
export function readJournal(path) {
  if (!existsSync(path)) return []
  const entries = []
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (line.trim() === '') continue
    try {
      entries.push(JSON.parse(line))
    } catch {
      // a line cut short by a crash: the rest of the journal still counts
    }
  }
  return entries
}

function sessionFile(cwd, sessionId) {
  return join(rootDir(cwd), 'sessions', sessionId.replace(/[^A-Za-z0-9_-]/g, '_'))
}

/** Names `id` as the loop `sessionId` runs. */
export function bindSession(cwd, sessionId, id) {
  const path = sessionFile(cwd, sessionId)
  mkdirSync(join(rootDir(cwd), 'sessions'), { recursive: true })
  writeAtomic(path, `${id}\n`)
}

export function unbindSession(cwd, sessionId) {
  rmSync(sessionFile(cwd, sessionId), { force: true })
}

/** The loop a session runs: `{ id, paths, state, config }`, or null. */
export function loopForSession(cwd, sessionId) {
  if (!sessionId) return null
  let id
  try {
    id = readFileSync(sessionFile(cwd, sessionId), 'utf8').trim()
  } catch {
    return null
  }
  return openLoop(cwd, id)
}

export function openLoop(cwd, id) {
  const paths = files(loopDir(cwd, id))
  const state = readJson(paths.state)
  const config = readJson(paths.config)
  if (!state || !config) return null
  return { id, paths, state, config }
}

/** Every loop of this repository, newest first. */
export function listLoops(cwd) {
  const dir = join(rootDir(cwd), 'loops')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .sort()
    .reverse()
    .map((id) => openLoop(cwd, id))
    .filter(Boolean)
}
