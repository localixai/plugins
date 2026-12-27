// The rules a version is judged by when it meets another one: inside the limits first, then the score.

import { hold, openLane } from './lanes.mjs'
import { outside } from './limits.mjs'
import { contest } from './race.mjs'
import { judgeBetter, judgeRepair, judgeSimpler } from './stats.mjs'

/** Verdicts that win a meeting. */
export const WON = ['better', 'fits', 'nearer', 'as-good']

// Two measures this close stand equally far outside a limit.
const AS_FAR = Math.log(1.02)

export const sideOf = (medians, side) => Object.fromEntries(Object.entries(medians).map(([name, sides]) => [name, sides[side]]))

/** Whether version `a` ranks above `b`: first by how it stands to the limits, then by its gain. */
export function ahead(a, b) {
  const alike = (a.excess === 0) === (b.excess === 0) && Math.abs(a.excess - b.excess) <= AS_FAR
  return alike ? a.gain > b.gain : a.excess < b.excess
}

/**
 * Has `candidate`, a lane, meet the version `against`, which is built in the lane named `lane`. With
 * `floor` no scenario may fall below the original; `as` says what it is judged as: a gain, unless it is a `simpler` version or a `fix`.
 * Returns what the race returns, with `version`: how the candidate stands to the original now.
 */
export function meet(search, against, lane, candidate, { floor, as = 'gain', ...how } = {}) {
  const holder = hold(search, openLane(search, lane), against.tree)
  const { minGain, maxLoss } = search.config
  const judge = { gain: judgeBetter, simpler: judgeSimpler, fix: judgeRepair }[as]
  const decide = (summary, medians, paid) => {
    const { excess, why } = outside(search, sideOf(medians, 'challenger'), sum(against.paid, paid))
    const now = { excess, why: why.length ? why.join('\n') : undefined }
    if (excess > 0 && (against.excess === 0 || excess > against.excess + AS_FAR)) return { verdict: 'over', ...now }
    if (excess === 0 && against.excess > 0) return { verdict: 'fits', ...now }
    if (excess < against.excess - AS_FAR) return { verdict: 'nearer', ...now }
    return { ...judge(summary, { minGain, maxLoss, floor }, against.each), ...now }
  }
  const met = contest(search, holder, candidate, decide, how)
  const each = Object.fromEntries(Object.entries(against.each).map(([name, gain]) => [name, gain + met.summary.each[name].mean]))
  return { ...met, version: { gain: against.gain + met.summary.total.mean, each, paid: sum(against.paid, met.paid), excess: met.excess } }
}

/** Two tables of log ratios, by scenario and measure, one after the other. */
const sum = (before, after) => Object.fromEntries(Object.entries(after).map(([name, measures]) => [name, Object.fromEntries(Object.entries(measures).map(([measure, ratio]) => [measure, ratio + (before[name]?.[measure] ?? 0)]))]))
