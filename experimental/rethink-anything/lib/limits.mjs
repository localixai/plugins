// Limits: what a better score may not be paid with. Memory, time, the loss of a model's quality.

import { amount } from './words.mjs'

const NEXT_TO_NOTHING = 1e-12

/** The log of how many times `value` is above `bound`; 0 when it is not above. */
const above = (value, bound) => (value > bound ? Math.log(Math.max(value, NEXT_TO_NOTHING) / Math.max(bound, NEXT_TO_NOTHING)) : 0)

/**
 * How a version stands to the limits: `{ excess, why }`. An excess of 0 is inside all of them;
 * otherwise it says how far outside the worst measure is, and `why` names every one that is. `medians`
 * holds the version's measures by scenario, `paid` how they stand to the original's, as log ratios.
 */
export function outside({ config }, medians, paid) {
  const found = config.scenarios.flatMap(({ name }) => config.limits.flatMap((limit) => {
    const value = medians[name][limit.name]
    const times = Math.exp(paid[name]?.[limit.name] ?? 0)
    const is = `${limit.name} in ${name} is ${amount(limit.name, value)}`
    const stands = `${limit.name} in ${name} is ${Number(times.toPrecision(3))} times the original's`
    return [
      { excess: above(value, limit.atMost), why: `${is}; the limit is at most ${amount(limit.name, limit.atMost)}` },
      { excess: above(limit.atLeast, value), why: `${is}; the limit is at least ${amount(limit.name, limit.atLeast)}` },
      { excess: above(times, limit.atMostTimes), why: `${stands}; the limit is at most ${limit.atMostTimes} times` },
      { excess: above(limit.atLeastTimes, times), why: `${stands}; the limit is at least ${limit.atLeastTimes} times` },
    ]
  })).filter(({ excess }) => excess > 0)
  return { excess: Math.max(0, ...found.map(({ excess }) => excess)), why: found.map(({ why }) => why) }
}
