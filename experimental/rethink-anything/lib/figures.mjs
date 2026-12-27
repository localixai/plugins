// What the page's components draw: the judge's own numbers, read from the state and the journal of a
// finished search. The agent writes the page's words and never these figures, so a page cannot claim
// more than was measured. Gains leave here as ratios.

import { journal } from './store.mjs'
import { BUILT_IN } from './config.mjs'
import { amount, paid, times } from './words.mjs'

const words = (gain) => ({ gain: Math.exp(gain), text: times(gain) })

export function figures(search) {
  const { config, state } = search
  const { final } = state
  const score = config.score.name
  return {
    goal: config.goal,
    score,
    unit: BUILT_IN.includes(score) ? undefined : score,
    // Whether less of the score is better: then the original's share can be filled with what is there now.
    less: config.score.better !== 'higher',
    verdict: final?.verdict,
    gain: final && { ...words(final.summary.total.mean), low: times(final.summary.total.low), high: times(final.summary.total.high), rounds: final.summary.rounds },
    scenarios: final ? Object.entries(final.summary.each).map(([name, each]) => ({ name, ...words(each.mean), before: side(score, final.before[name]), now: side(score, final.now[name]) })) : [],
    rivals: (final?.field ?? []).filter((rival) => !rival.why).map((rival) => ({ name: rival.name, right: rival.right, ...words(final.summary.total.mean - rival.summary.total.mean) })),
    costs: final ? costs(score, final) : [],
    tries: tries(search),
    levels: final ? levels(search) : [],
  }
}

/** What the gain is paid with, or brings besides: every other measure against the original's. */
const costs = (score, { before, now }) => Object.keys(Object.values(now)[0]).filter((measure) => measure !== score)
  .map((measure) => ({ measure, log: paid(measure, before, now) })).filter(({ log }) => Number.isFinite(log))
  .map(({ measure, log }) => ({ measure, ...words(log) }))

const side = (score, medians) => ({ value: medians[score], text: amount(score, medians[score]) })

/** Every try in its order; `gain` is how a kept version stood to the original, by the sum of its steps. */
function tries(search) {
  const fallen = fallenOf(search)
  return entries(search, 'try').map(({ n, line, level, idea, kept, leads, verdict, summary, version, tree }) => ({
    n, line, level, verdict,
    idea: idea.slice(level.length + 1).trim(),
    kept: kept && !fallen.has(tree),
    leads: Boolean(leads) && !fallen.has(tree),
    step: summary && times(summary.total.mean),
    gain: kept ? Math.exp(version.gain) : undefined,
  }))
}

const entries = (search, kind) => journal(search).filter((entry) => entry.kind === kind)
const fallenOf = (search) => new Set(entries(search, 'fault').map((entry) => entry.tree))

/** How much of the champion's gain came from each level, as factors in the order they first helped. */
function levels(search) {
  const sums = new Map()
  let reached = 0
  for (const { level, version } of way(search)) {
    sums.set(level, (sums.get(level) ?? 0) + version.gain - reached)
    reached = version.gain
  }
  return [...sums].filter(([, gain]) => gain > 0).map(([level, gain]) => ({ level, ...words(gain) }))
}

/** The versions the champion was built on, the first one first: back along its line, then along the line that one grew from. */
function way(search) {
  const notes = journal(search)
  const fallen = fallenOf(search)
  const kept = (entry) => entry.kind === 'try' && entry.kept && !fallen.has(entry.tree)
  const found = []
  let index = notes.findIndex((entry) => entry.kind === 'try' && entry.n === search.state.lines[search.state.champion].n)
  while (index >= 0) {
    found.unshift(notes[index])
    const { line } = notes[index]
    const before = (test) => notes.findLastIndex((entry, at) => at < index && test(entry))
    const previous = before((entry) => kept(entry) && entry.line === line)
    if (previous >= 0) {
      index = previous
      continue
    }
    const opened = before((entry) => entry.kind === 'line' && entry.line === line)
    const from = opened >= 0 ? String(notes[opened].from) : 'original'
    if (from === 'original') break
    // A line grows from a numbered version, or from the best one that another line had at that moment.
    index = notes.findLastIndex((entry, at) => at < opened && entry.kind === 'try' && (/^\d+$/.test(from) ? String(entry.n) === from : kept(entry) && entry.line === from))
  }
  return found.filter((entry) => entry.version)
}
