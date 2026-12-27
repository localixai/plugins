// The judge. The agent proposes a version; the judge checks that its answers are right and its
// costs inside the limits, races it, and alone decides whether it is kept and whether it leads. A
// version is kept only on proof: "about the same" and "cannot tell" are both a no.

import { availableParallelism, loadavg } from 'node:os'
import { overBudget } from './budget.mjs'
import { isProtected } from './config.mjs'
import { changedPaths, growth, setRef, snapshot, toplevel } from './git.mjs'
import { build, openLane } from './lanes.mjs'
import { LEVELS } from './levels.mjs'
import { championOf, currentLine, demote, faulty } from './lines.mjs'
import { Disqualified } from './race.mjs'
import { ahead, meet, WON } from './rules.mjs'
import { alone, mustBeOpen, note, save, setIdle, triesOf } from './store.mjs'
import { askTraps, keepTrap } from './traps.mjs'

// `first` opens a line: it is right, and that is enough to begin with.
const KEPT = [...WON, 'first']
const PROGRESS = ['better', 'fits', 'nearer', 'first']
// These say nothing about the version itself: they cost no patience, and the same files may be tried again.
const UNJUDGED = ['refused', 'best-wrong', 'flaky']

/** How much of the machine other work takes, in percent, when it is enough to disturb a clock. */
export function busy() {
  const share = Math.round((loadavg()[0] / availableParallelism()) * 100)
  return share > 50 ? share : undefined
}

/**
 * Judges the working tree as it is now, on the line it is on. `idea` is "<level>: <what>". With
 * `simpler` the version must be shorter and no worse instead of better; with `fix`, which mends what the race cannot
 * see, it falls only when a real loss is proven. Returns `{ search, entry }`,
 * the entry as the journal keeps it.
 */
export function attempt({ cwd, idea, simpler = false, fix = false, now = new Date() }) {
  const level = Object.keys(LEVELS).find((name) => idea?.startsWith(`${name}:`))
  if (!level) throw new Error(`name the idea as "<level>: <what you did>", the level being one of ${Object.keys(LEVELS).join(', ')}`)
  const top = toplevel(cwd)
  return alone(top, () => {
    const search = mustBeOpen(top)
    const over = overBudget(search, now)
    if (over) throw new Error(`the budget is spent (${over}): run finish`)
    const line = currentLine(search)
    const how = { simpler, fix }
    const tree = snapshot(top, search.paths.scratch)
    refuseRepeat(search, line, tree, how)
    const entry = { kind: 'try', n: search.state.tries + 1, line, level, idea, simpler: simpler || undefined, fix: fix || undefined, tree, at: now.toISOString() }
    Object.assign(entry, judgeVersion(search, line, tree, how))
    settle(search, entry)
    return { search, entry }
  })
}

function refuseRepeat(search, line, tree, { simpler, fix }) {
  const best = search.state.lines[line]
  if (tree === (best ?? championOf(search.state)).tree) throw new Error(`nothing differs from the best version of line ${best ? line : search.state.champion}: change the code first`)
  if (faulty(search).has(tree)) return
  const twin = triesOf(search).find((entry) => entry.tree === tree && entry.line === line && Boolean(entry.simpler) === simpler && Boolean(entry.fix) === fix && !UNJUDGED.includes(entry.verdict))
  if (twin) throw new Error(`this is exactly version ${twin.n} (${twin.verdict}): its verdict stands. Try something else.`)
}

function settle(search, entry) {
  const { state, top, id } = search
  entry.kept = KEPT.includes(entry.verdict)
  state.tries = entry.n
  setIdle(search, 0)
  if (PROGRESS.includes(entry.verdict)) state.dry = 0
  else if (!entry.simpler && !entry.fix && !UNJUDGED.includes(entry.verdict)) state.dry += 1
  setRef(top, `${id}/version/${entry.n}`, entry.tree)
  if (entry.kept) {
    state.lines[entry.line] = { n: entry.n, tree: entry.tree, ...entry.version }
    setRef(top, `${id}/line/${entry.line}`, entry.tree)
    if (entry.leads) state.champion = entry.line
  }
  // The journal first: a state that counts a try the journal does not know could not go back to it.
  note(search, entry)
  save(search)
}

function judgeVersion(search, line, tree, { simpler, fix }) {
  const { top, state, config } = search
  const best = state.lines[line]
  const forbidden = changedPaths(top, state.original, tree).filter((path) => isProtected(config, path))
  if (forbidden.length) return { verdict: 'refused', why: `it changes ${forbidden.slice(0, 5).join(', ')}, which the search protects` }
  const grew = growth(top, (best ?? championOf(state)).tree, tree)
  if ((simpler || fix) && !best) return { verdict: 'refused', why: `a new line has nothing to ${fix ? 'fix' : 'simplify'} yet` }
  if (simpler && grew >= 0) return { verdict: 'refused', why: `a simplification must remove lines; this one adds ${grew}` }
  const candidate = openLane(search, 'candidate')
  const built = build(search, candidate, tree)
  if (!built.ok) return { verdict: 'broken', why: built.why }
  try {
    askTraps(search, candidate)
    return { grew, ...raceOn(search, candidate, line, simpler ? 'simpler' : fix ? 'fix' : 'gain') }
  } catch (error) {
    if (!(error instanceof Disqualified)) throw error
    return disqualify(search, line, error)
  }
}

/** The verdict when a run of the race could not be scored, whichever lane's it was. */
function disqualify(search, line, { lane, heat, kind, message }) {
  if (lane === 'original') throw new Error(`the original itself failed on a new input: ${message}`)
  if (kind === 'flaky') return { verdict: 'flaky', why: message }
  if (kind === 'memory') return { verdict: 'remembers', why: message }
  try {
    keepTrap(search, heat)
  } catch (error) {
    if (!(error instanceof Disqualified)) throw error
    throw new Error(`the original itself failed on a new input: ${error.message}`)
  }
  if (lane === 'candidate') return { verdict: 'wrong', why: message }
  // The version it met was proven on other inputs. Wrong on this one, it loses its place.
  demote(search, lane === 'champion' ? search.state.champion : line, message)
  return { verdict: 'best-wrong', why: message }
}

/** Races the candidate against its line's best, and against the champion when it may lead. */
function raceOn(search, candidate, line, as) {
  const { state } = search
  const champion = championOf(state)
  const best = state.lines[line]
  const leading = line === state.champion
  const crowned = (met) => ({ ...met, leads: true, version: { ...met.version, led: true } })
  if (!best) {
    // Nothing of its own to beat yet. The race says how far it has to go, or that it is there.
    const met = { ...meet(search, champion, 'champion', candidate, { floor: true }), against: 'champion' }
    return WON.includes(met.verdict) ? crowned(met) : { ...met, verdict: 'first', met: met.verdict }
  }
  const against = leading ? 'champion' : 'line'
  const step = { ...meet(search, best, against, candidate, { floor: leading, as }), against }
  if (!WON.includes(step.verdict)) return step
  if (leading) return crowned(step)
  if (!ahead(step.version, champion)) return step
  // By the sum of its steps it is ahead of the champion. Only a race between the two proves it.
  const duel = meet(search, champion, 'champion', candidate, { floor: true })
  const lead = duel.summary.total
  return WON.includes(duel.verdict) ? { ...crowned({ ...step, version: duel.version }), lead } : { ...step, lead, met: duel.verdict }
}
