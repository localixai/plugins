// When a search ends by itself.

import { championOf } from './lines.mjs'

/** Which limit of the budget is reached, in words, or undefined. */
export function overBudget({ state, config }, now = new Date()) {
  const minutes = (now.getTime() - Date.parse(state.startedAt)) / 60000
  if (state.tries >= config.budget.tries) return `${state.tries} tries`
  if (minutes >= config.budget.minutes) return `${Math.round(minutes)} minutes`
  if (state.dry >= config.budget.dry) return `${state.dry} tries in a row without a gain`
  return undefined
}

function targetReached({ state, config }) {
  const champion = championOf(state)
  return config.target !== undefined && champion.excess === 0 && Math.exp(champion.gain) >= config.target
}

/** Why an open search should end now, or undefined. */
export function ending(search, now) {
  if (targetReached(search)) return 'the target is reached'
  const over = overBudget(search, now)
  return over && `the budget is spent (${over})`
}
