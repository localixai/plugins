// Lines of design. A new design starts out worse than one that was tuned for hours: judged against
// the champion alone, it would never live to its second version. So every design is a line with a
// best version of its own, and that is what the line's next version has to beat. When a line's best
// is proven better than the champion, it becomes the champion.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { changedPaths, ownDir, REFS, restore, setRef, snapshot } from './git.mjs'
import { hold, openLane } from './lanes.mjs'
import { Disqualified } from './race.mjs'
import { ahead, meet, WON } from './rules.mjs'
import { journal, mustBeOpen, note, save, triesOf } from './store.mjs'
import { askTraps, keepTrap } from './traps.mjs'

/** The line a search starts with; its first version is the original. */
export const MAIN = 'main'

export const championOf = (state) => state.lines[state.champion]

const pointer = (top) => join(ownDir(top), 'rethink-line')

/** The line this working tree is on. Each worktree has its own. */
export function currentLine({ id, top }) {
  const path = pointer(top)
  if (!existsSync(path)) return MAIN
  const [search, name] = readFileSync(path, 'utf8').trim().split(' ')
  return search === id ? name : MAIN
}

/**
 * Puts this working tree on line `name`: at the line's best version, or, for a new line, at the
 * champion, the original (`from` = "original") or version `from`. Returns what `bring` returns, and
 * whether the line is new.
 */
export function switchLine({ cwd, name, from, now = new Date() }) {
  const search = mustBeOpen(cwd)
  if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(name ?? '')) throw new Error('name the line in small letters, digits and hyphens')
  const { state } = search
  const created = !state.lines[name]
  if (!created && from !== undefined) throw new Error(`line ${name} is there already, at its best version; \`back <n>\` brings another version`)
  const tree = created ? treeOf(search, from) ?? championOf(state).tree : state.lines[name].tree
  const brought = bring(search, tree)
  writeFileSync(pointer(search.top), `${search.id} ${name}\n`)
  if (created) note(search, { kind: 'line', line: name, from: from ?? state.champion, at: now.toISOString() })
  return { created, ...brought }
}

function treeOf(search, from) {
  if (from === undefined) return undefined
  if (from === 'original') return search.state.original
  const entry = triesOf(search).find((item) => String(item.n) === String(from))
  if (!entry) throw new Error(`there is no version ${from}`)
  return entry.tree
}

/** Brings the working tree back to its line's best version, or to version `n`. `champion` names the line that leads, when it is another. */
export function back({ cwd, n }) {
  const search = mustBeOpen(cwd)
  const { state } = search
  const here = currentLine(search)
  const brought = bring(search, treeOf(search, n) ?? (state.lines[here] ?? championOf(state)).tree)
  return n === undefined && state.lines[here] && here !== state.champion ? { ...brought, champion: state.champion } : brought
}

/**
 * Restores `tree`, all of it or the paths in `only`. Edits that no version holds are kept under a ref
 * first. Returns `{ paths, unjudged, ref }`: what changed, and which of those paths held such edits.
 */
export function bring(search, tree, only) {
  const { top, paths, state } = search
  const left = snapshot(top, paths.scratch)
  const seen = new Set([state.original, ...triesOf(search).map((entry) => entry.tree)])
  const restored = restore(top, tree, paths.scratch, only)
  if (seen.has(left) || restored.length === 0) return { paths: restored, unjudged: [] }
  const name = `${search.id}/left/${left.slice(0, 12)}`
  setRef(top, name, left)
  // An edit is new when no version of the search holds the path as it was.
  const held = [...seen].map((version) => new Set(changedPaths(top, version, left)))
  return { paths: restored, unjudged: restored.filter((path) => held.every((differs) => differs.has(path))), ref: `${REFS}/${name}` }
}

/** The paths that any version of the search has changed: what the search may put into the working tree. */
export const touched = ({ top, state }, tries) => new Set(tries.flatMap((entry) => changedPaths(top, state.original, entry.tree)))

/**
 * Takes the best version of line `name` from its place. The newest earlier version of the line that
 * answers every trap right stands in for it; a line with none left is closed. Then the champion is
 * named anew.
 */
export function demote(search, name, why, now = new Date()) {
  const { state } = search
  const fallen = state.lines[name]
  note(search, { kind: 'fault', line: name, n: fallen.n, tree: fallen.tree, why, at: now.toISOString() })
  delete state.lines[name]
  const next = earlier(search, name).find((version) => survives(search, version.tree))
  if (next) state.lines[name] = next
  if (name === state.champion) crown(search)
  save(search)
}

/** The trees that lost their place once. */
export const faulty = (search) => new Set(journal(search).filter((entry) => entry.kind === 'fault').map((entry) => entry.tree))

/** The kept versions of a line that never fell, the newest first; the main one ends with the original. */
function earlier(search, name) {
  const fallen = faulty(search)
  const versions = triesOf(search).filter((entry) => entry.kept && entry.line === name && !fallen.has(entry.tree)).reverse()
  return [...versions.map(({ n, tree, version }) => ({ n, tree, ...version })), ...(name === MAIN ? [search.state.first] : [])]
}

function survives(search, tree) {
  if (tree === search.state.original) return true
  try {
    askTraps(search, hold(search, openLane(search, 'line'), tree))
    return true
  } catch (error) {
    if (error instanceof Disqualified) return false
    throw error
  }
}

/**
 * Names the champion: the best of the lines whose best version has led before, or proves now that it is
 * better than the original. A first version of a line was kept for being right, and no more than that.
 */
function crown(search) {
  const { state } = search
  const names = Object.keys(state.lines).sort((a, b) => (ahead(state.lines[a], state.lines[b]) ? -1 : 1))
  for (const name of names) {
    if (state.lines[name].led || provesItself(search, name)) {
      state.champion = name
      return
    }
  }
  const led = earlier(search, MAIN).find((version) => version.led && survives(search, version.tree))
  state.lines[MAIN] = led
  state.champion = MAIN
}

function provesItself(search, name) {
  const { state } = search
  const best = state.lines[name]
  try {
    const met = meet(search, state.first, 'original', hold(search, openLane(search, 'line'), best.tree), { floor: true })
    if (!WON.includes(met.verdict)) return false
    state.lines[name] = { ...best, ...met.version, led: true }
    return true
  } catch (error) {
    if (!(error instanceof Disqualified) || error.lane === 'original') throw error
    keepTrap(search, error.heat)
    return false
  }
}
