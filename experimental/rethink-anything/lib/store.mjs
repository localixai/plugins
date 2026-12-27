// Where a search keeps its state: <git common dir>/rethink-anything/, one folder per search. One
// search is open at a time in a repository. What is built and measured lies in the temporary folder:
// inside the repository, a tool that looks through the folders above would find the person's own files.

import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { commonDir, toplevel } from './git.mjs'
import { alone as locked } from './lock.mjs'

const root = (top) => join(commonDir(top), 'rethink-anything')

/** The study of the system: what limits it and what could be done. It outlives a search. */
export const studyPath = (top) => join(root(top), 'study.md')

function pathsOf(dir, work) {
  return {
    dir,
    config: join(dir, 'config.json'),
    state: join(dir, 'state.json'),
    journal: join(dir, 'journal.jsonl'),
    idle: join(dir, 'idle'),
    report: join(dir, 'REPORT.md'),
    page: join(dir, 'page.html'),
    picture: join(dir, 'page.png'),
    traps: join(dir, 'traps'),
    work,
    lanes: join(work, 'lanes'), // a checkout and its build for each side of a race
    place: join(work, 'at'), // where every version is built and run
    inputs: join(work, 'inputs'),
    run: join(work, 'run'), // the run that is on: its input, its output, its temporary folder
    pid: join(work, 'pid'),
    scratch: join(work, 'scratch'),
  }
}

function writeJson(path, value) {
  writeFileSync(`${path}.tmp`, `${JSON.stringify(value, null, 2)}\n`)
  renameSync(`${path}.tmp`, path) // a reader never sees half a file
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'))

export function createSearch(top, config, now) {
  const id = `${now.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${randomBytes(2).toString('hex')}`
  const paths = pathsOf(join(root(top), 'searches', id), join(tmpdir(), `rethink-${id}`))
  for (const dir of [paths.dir, paths.traps, paths.lanes, paths.scratch]) mkdirSync(dir, { recursive: true })
  return { id, top, config, paths, state: undefined }
}

/** The repository's open search, or null. `top` is the tree the caller works in, a worktree too. */
export function openSearch(cwd) {
  const top = toplevel(cwd)
  if (!top) return null
  const pointer = join(root(top), 'open')
  if (!existsSync(pointer)) return null
  const id = readFileSync(pointer, 'utf8').trim()
  const dir = join(root(top), 'searches', id)
  const state = readJson(join(dir, 'state.json'))
  const paths = pathsOf(dir, state.work)
  // The system may have emptied its temporary folder: the lanes are then built again.
  for (const path of [paths.lanes, paths.scratch]) mkdirSync(path, { recursive: true })
  return { id, top, config: readJson(paths.config), paths, state }
}

/** The repository's latest search that has ended: what a page can be made of. */
export function lastFinished(cwd) {
  const top = toplevel(cwd)
  if (!top) throw new Error('not inside a git repository')
  const searches = join(root(top), 'searches')
  for (const id of existsSync(searches) ? readdirSync(searches).sort().reverse() : []) {
    const dir = join(searches, id)
    if (!existsSync(join(dir, 'state.json'))) continue
    const state = readJson(join(dir, 'state.json'))
    const paths = pathsOf(dir, state.work)
    if (state.status === 'finished') return { id, top, config: readJson(paths.config), paths, state }
  }
  throw new Error('no search has been finished here: a page shows what the last race proved')
}

export function mustBeOpen(cwd) {
  const search = openSearch(cwd)
  if (!search) throw new Error('no search is open here')
  return search
}

export function save(search) {
  writeJson(search.paths.config, search.config)
  writeJson(search.paths.state, search.state)
  const pointer = join(root(search.top), 'open')
  if (search.state.status === 'open') writeFileSync(pointer, `${search.id}\n`)
  else rmSync(pointer, { force: true })
}

export function note(search, entry) {
  appendFileSync(search.paths.journal, `${JSON.stringify(entry)}\n`)
}

export function journal({ paths }) {
  if (!existsSync(paths.journal)) return []
  return readFileSync(paths.journal, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
}

export const triesOf = (search) => journal(search).filter((entry) => entry.kind === 'try')

// Turns in a row that ended with no try. A file of its own: the hook that counts them must never
// write the state, which a try in another process may be about to replace.
export const idleTurns = ({ paths }) => (existsSync(paths.idle) ? Number(readFileSync(paths.idle, 'utf8')) : 0)
export const setIdle = ({ paths }, turns) => writeFileSync(paths.idle, String(turns))

/**
 * Runs `work` alone: first in this repository, whose state it may change, then on this machine,
 * where another search, in another project or a subagent's worktree, may be measuring. Two
 * measurements at once are two wrong ones. The order is always the same, so nobody waits in a ring.
 */
export function alone(top, work) {
  mkdirSync(root(top), { recursive: true })
  const machine = process.env.RETHINK_ANYTHING_LOCK ?? join(tmpdir(), 'rethink-anything.lock')
  return locked(join(root(top), 'lock'), () => locked(machine, work))
}
