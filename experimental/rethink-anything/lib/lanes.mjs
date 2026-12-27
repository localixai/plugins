// Lanes: clean checkouts of the project, each with a build of its own. `original` is the system as
// it was, `champion` the best version proven so far, `line` the best of another line of design,
// `candidate` the version being tried. Nothing is measured in the person's working tree, so what
// git ignores there (a cache, a leftover answer) cannot help a version.
//
// Every lane is built and run at one and the same place: the length of a path alone can change a
// program's speed, and a path that gets into an answer would make two right answers differ.

import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { acceptTracked, checkout, mend, strayed } from './git.mjs'
import { run } from './run.mjs'

// More files than this in a build cost too much to look through after every run.
const WATCHED = 50_000

export function openLane(search, name) {
  const at = (suffix) => join(search.paths.lanes, `${name}${suffix}`)
  return { name, dir: at(''), index: at('.index'), built: at('.built'), holds: at('.tree') }
}

/** Does `work` with the lane at the place where every lane is built and run. */
export function inPlace({ paths }, lane, work) {
  rmSync(paths.place, { recursive: true, force: true }) // a judge that was killed may have left one there
  renameSync(lane.dir, paths.place)
  try {
    return work(paths.place)
  } finally {
    renameSync(paths.place, lane.dir)
  }
}

/** Puts `tree` into the lane and builds it. Returns `{ ok }` or `{ ok: false, why }`. */
export function build(search, lane, tree) {
  const { top, config, state } = search
  rmSync(lane.holds, { force: true })
  if (!existsSync(lane.dir)) rmSync(lane.index, { force: true })
  mkdirSync(lane.dir, { recursive: true })
  return inPlace(search, lane, (dir) => {
    checkout(top, tree, dir, lane.index)
    // A clean start, less the folders that make the next build incremental.
    sweep(dir, strayed(top, dir, lane.index).untracked, [...config.caches, ...config.share])
    for (const path of config.share) link(join(state?.home ?? top, path), join(dir, path))
    if (config.build) {
      const done = run(config.build, { cwd: dir, timeoutSec: config.buildTimeoutSec, dir: join(search.paths.scratch, 'build'), pid: search.paths.pid })
      if (!done.ok) return { ok: false, why: `the build failed (${done.why})\n${done.tail}` }
    }
    acceptTracked(top, dir, lane.index) // a build may write into files git tracks
    const products = strayed(top, dir, lane.index).untracked
    writeFileSync(lane.built, JSON.stringify({ products, files: filesOf(dir, products) }))
    writeFileSync(lane.holds, tree)
    return { ok: true }
  })
}

/** The lane with `tree` built in it, by an earlier build when it is still there. */
export function hold(search, lane, tree) {
  if (existsSync(lane.dir) && existsSync(lane.holds) && readFileSync(lane.holds, 'utf8') === tree) return lane
  const built = build(search, lane, tree)
  if (!built.ok) throw new Error(`a version that was built before does not build now: ${built.why}`)
  return lane
}

/**
 * Brings the lane back to how its build left it, so that no run helps the next one: new files go,
 * tracked files are written again. Returns the files of the build itself that the run has changed,
 * which cannot be brought back.
 */
export function tidy({ top }, lane, dir) {
  const { products, files } = JSON.parse(readFileSync(lane.built, 'utf8'))
  const { untracked, changed } = strayed(top, dir, lane.index)
  sweep(dir, untracked, products)
  mend(top, dir, lane.index, changed)
  if (!files) return []
  const now = filesOf(dir, products) ?? {}
  for (const path of Object.keys(now)) if (!(path in files)) rmSync(join(dir, path), { recursive: true, force: true })
  return Object.keys(files).filter((path) => now[path] !== files[path])
}

/** Whether the lane's build is small enough to be looked through after every run. */
export const isWatched = (lane) => Boolean(JSON.parse(readFileSync(lane.built, 'utf8')).files)

/** Removes the `entries` of `dir`, except what `keep` names, also when that lies deeper. */
function sweep(dir, entries, keep) {
  const kept = new Set(keep)
  for (const entry of entries) {
    if (kept.has(entry) || keep.some((path) => entry.startsWith(`${path}/`))) continue
    if (keep.some((path) => path.startsWith(`${entry}/`))) sweep(dir, readdirSync(join(dir, entry)).map((name) => `${entry}/${name}`), keep)
    else rmSync(join(dir, entry), { recursive: true, force: true })
  }
}

/** Every file under `roots` with what tells that it was written: `{ path: "size time" }`; null when there are too many. */
function filesOf(dir, roots) {
  const found = {}
  let count = 0
  const visit = (path) => {
    const info = lstatSync(join(dir, path), { throwIfNoEntry: false })
    if (!info) return true
    if (!info.isDirectory()) {
      found[path] = `${info.size} ${info.mtimeMs}`
      return ++count <= WATCHED
    }
    return readdirSync(join(dir, path)).every((name) => visit(`${path}/${name}`))
  }
  return roots.every(visit) ? found : null
}

// Ignored folders too big to copy (a model, a data set) are linked from the tree the search was
// started in: a subagent's worktree does not have them. Where git tracks a part of the folder, what
// is missing is linked one by one.
function link(from, to) {
  if (!existsSync(from)) throw new Error(`share: ${from} does not exist`)
  const there = lstatSync(to, { throwIfNoEntry: false })
  if (there?.isDirectory()) for (const name of readdirSync(from)) link(join(from, name), join(to, name))
  if (there) return
  mkdirSync(dirname(to), { recursive: true })
  symlinkSync(from, to)
}
