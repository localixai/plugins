// Numbers as people read them.

import { BUILT_IN } from './config.mjs'

/** A log ratio: `1.34×`. */
export function times(log) {
  const ratio = Number(Math.exp(log).toPrecision(6)) // 9.9999999 is 10
  return `${ratio >= 100 ? ratio.toFixed(0) : ratio >= 10 ? ratio.toFixed(1) : ratio.toFixed(ratio < 2 ? 3 : 2)}×`
}

export const range = ({ low, high }) => `${times(low)} to ${times(high)}`

/** A measure's value; the judge's own measures come with their unit. */
export function amount(name, value) {
  if (value === undefined) return '–'
  if (name === 'time' || name === 'cpu') return value >= 10000 ? `${(value / 1000).toFixed(1)} s` : `${value < 10 ? value.toFixed(2) : value.toFixed(0)} ms`
  if (name === 'memory') return `${(value / 1e6).toFixed(value < 1e7 ? 1 : 0)} MB`
  return Number(value.toPrecision(4)).toLocaleString('en-US', { maximumSignificantDigits: 4 })
}

/** The name of a printed measure, which is its unit, for the head of a column: `Now, ms`. */
export const unit = (name) => (BUILT_IN.includes(name) ? '' : `, ${name}`)
