// Ending a search. The sum of a champion's steps is an estimate that luck has fed: here it meets the
// original itself on new inputs, and that one measurement is the number to tell people. A champion that
// does not hold gives way to an earlier version, down to the original. Then the rivals run on the same
// inputs.

import { existsSync, rmSync } from 'node:fs'
import { changedPaths, setRef, snapshot, toplevel } from './git.mjs'
import { Inputs } from './inputs.mjs'
import { hold, openLane } from './lanes.mjs'
import { bring, championOf, demote, touched } from './lines.mjs'
import { Disqualified, weigh, withCosts } from './race.mjs'
import { meetRivals } from './rivals.mjs'
import { meet, sideOf, WON } from './rules.mjs'
import { alone, mustBeOpen, save, triesOf } from './store.mjs'
import { askTraps, keepTrap } from './traps.mjs'

/**
 * Returns the finished search. Its state then holds
 *   final     the last race of the version handed over; undefined when that is the original
 *   unproven  the last race of a version that was kept but could not be confirmed
 *   handed    what the working tree got: `{ paths, unjudged, ref, others }`
 */
export function finish({ cwd, reason, now = new Date() }) {
  return alone(toplevel(cwd), () => {
    const search = mustBeOpen(cwd)
    const { state, paths } = search
    // The person's own tree, wherever this was called from.
    const home = { ...search, top: existsSync(state.home) ? state.home : search.top }
    const { final, unproven } = lastRaces(search)
    const tree = final ? championOf(state).tree : state.original
    const tries = triesOf(search)
    // Only what versions changed is written: whatever else is new in the tree is the person's own.
    const only = touched(home, tries)
    const others = changedPaths(home.top, state.original, snapshot(home.top, paths.scratch)).filter((path) => !only.has(path))
    const handed = { ...bring(home, tree, only), others }
    setRef(home.top, `${search.id}/champion`, championOf(state).tree)
    Object.assign(state, { status: 'finished', reason, final, unproven, handed, endedAt: now.toISOString() })
    save(search)
    clear(paths)
    return home
  })
}

function lastRaces(search) {
  const { state } = search
  while (championOf(state).tree !== state.original) {
    const last = lastRace(search)
    if (last && WON.includes(last.verdict)) return { final: last }
    // Earlier versions gained less: what cannot be confirmed for the best cannot be for them.
    if (last && ['same', 'unclear'].includes(last.verdict)) return { unproven: last }
    if (last) demote(search, state.champion, `the last race against the original said ${last.verdict}${last.scenario ? ` ${last.scenario}` : ''}${last.why ? `: ${last.why}` : ''}`)
  }
  return {}
}

/** One race of the champion against the original; undefined when it answered wrong and lost its place. */
function lastRace(search) {
  const { state, config } = search
  const champion = hold(search, openLane(search, 'champion'), championOf(state).tree)
  try {
    askTraps(search, champion)
    const inputs = new Inputs(search, { keep: true })
    const { version, ...last } = meet(search, state.first, 'original', champion, { floor: true, rounds: [...config.rounds, config.rounds.at(-1) * 2], inputs })
    const field = WON.includes(last.verdict) ? meetRivals(search, champion, [Math.min(config.rounds[0], last.summary.rounds)], inputs) : []
    const [before, now] = [['holder', 'original'], ['challenger', 'champion']].map(([side, lane]) => withCosts(sideOf(last.medians, side), WON.includes(last.verdict) ? weigh(search, openLane(search, lane), inputs.at(0)) : {}))
    return { ...last, before, now, costs: version.paid, field }
  } catch (error) {
    if (!(error instanceof Disqualified)) throw error
    if (error.lane !== 'champion') throw new Error(`the ${error.lane} itself failed on a new input: ${error.message}`)
    if (error.kind !== 'memory') keepTrap(search, error.heat)
    demote(search, state.champion, error.message)
    return undefined
  }
}

function clear(paths) {
  try {
    for (const dir of [paths.work, paths.traps]) rmSync(dir, { recursive: true, force: true })
  } catch {
    // A build may leave folders that nobody may write to. They are in the temporary folder: the report,
    // which is ready, matters more.
  }
}
