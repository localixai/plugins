// Rivals: the best known tools for the same job, run on the same inputs. "Better than what we began
// with" says little about a new method; next to the field it says something.

import { openLane } from './lanes.mjs'
import { contest, Disqualified, weigh, withCosts } from './race.mjs'
import { sideOf } from './rules.mjs'

/**
 * Races `lane` against every rival. Each result is `{ name, summary, medians, right }`: the lane's
 * gain over the rival, the rival's own measures, and whether its answers were right; or
 * `{ name, why }` for a rival that did not run here (it may not be installed).
 */
export function meetRivals(search, lane, rounds, inputs) {
  return search.config.rivals.map(({ name, run: command }) => {
    const rival = { ...openLane(search, 'original'), name, command }
    try {
      const { summary, medians, right } = contest(search, rival, lane, () => ({ verdict: 'unclear' }), { rounds, inputs })
      return { name, summary, medians: withCosts(sideOf(medians, 'holder'), weigh(search, rival, inputs.at(0))), right }
    } catch (error) {
      if (!(error instanceof Disqualified) || error.lane !== name) throw error
      return { name, why: error.message }
    }
  })
}
