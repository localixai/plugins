// What a set of paired measurements proves. Every number here is the logarithm of a ratio: 0 is "no
// better", log(2) is "twice as good", and gains multiply by adding up.

// Student's t, two-sided 99.5%, by degrees of freedom. Strict on purpose: a search tries dozens of
// ideas and looks at each up to three times, and at 95% some useless ones would pass by luck.
const T = [Infinity, 127.32, 14.089, 7.453, 5.598, 4.773, 4.317, 4.029, 3.833, 3.69, 3.581, 3.497, 3.428, 3.372, 3.326, 3.286, 3.252, 3.222, 3.197, 3.174, 3.153]

/** Mean and the interval the true mean lies in: `{ mean, low, high }`. */
export function interval(values) {
  const n = values.length
  const mean = values.reduce((sum, value) => sum + value, 0) / n
  if (n < 2) return { mean, low: -Infinity, high: Infinity }
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1)
  const half = variance === 0 ? 0 : T[Math.min(n - 1, T.length - 1)] * Math.sqrt(variance / n)
  return { mean, low: mean - half, high: mean + half }
}

/**
 * Sums up rounds. `rounds` is a list of `{ [scenario]: log ratio }`; the total of a round is the
 * weighted mean over scenarios, which makes the total ratio their weighted geometric mean.
 */
export function summarize(rounds, scenarios) {
  const weight = scenarios.reduce((sum, item) => sum + item.weight, 0)
  const total = interval(rounds.map((round) => scenarios.reduce((sum, item) => sum + (item.weight / weight) * round[item.name], 0)))
  const each = Object.fromEntries(scenarios.map((item) => [item.name, interval(rounds.map((round) => round[item.name]))]))
  return { total, each, rounds: rounds.length }
}

const log = (share) => Math.log(1 + share)

/**
 * The verdict on a challenger: `better`, `same` (proven not better by enough), `worse`, `worse-on`
 * (a scenario fell below what the original did; asked only with `floor`), or `unclear` (more rounds may
 * tell). `before` holds each scenario's log gain over the original so far.
 */
export function judgeBetter(summary, { minGain, maxLoss, floor }, before = {}) {
  const { total, each } = summary
  const low = floor ? Object.keys(each).filter((name) => (before[name] ?? 0) + each[name].mean < log(-maxLoss)) : []
  const lost = low.find((name) => each[name].high < 0)
  if (lost) return { verdict: 'worse-on', scenario: lost }
  // A scenario that looks lost but is not proven so: that is no gain yet either.
  if (low.length === 0 && total.low > 0 && total.mean >= log(minGain)) return { verdict: 'better' }
  if (total.high < 0) return { verdict: 'worse' }
  if (total.high < log(minGain)) return { verdict: 'same' }
  return { verdict: 'unclear', scenario: low[0] }
}

/**
 * The verdict on a simplification: nothing speaks for a loss above `minGain`, and one above `maxLoss` is
 * ruled out, in all and in every scenario.
 */
export function judgeSimpler(summary, { minGain, maxLoss }) {
  const { total, each } = summary
  const lost = Object.keys(each).find((name) => each[name].high < log(-maxLoss))
  if (lost) return { verdict: 'worse-on', scenario: lost }
  if (total.high < log(-minGain)) return { verdict: 'worse' }
  const doubt = Object.keys(each).find((name) => each[name].mean < log(-maxLoss))
  if (!doubt && total.mean >= log(-minGain) && total.low >= log(-maxLoss)) return { verdict: 'as-good' }
  return { verdict: 'unclear', scenario: doubt }
}

/**
 * The verdict on a repair. It mends what is wrong, so the doubt speaks for it: it falls only when a loss above `maxLoss` is
 * proven, and waits for more rounds while one looks likely.
 */
export function judgeRepair({ total, each }, { maxLoss }) {
  const lost = Object.keys(each).find((name) => each[name].high < log(-maxLoss))
  if (lost) return { verdict: 'worse-on', scenario: lost }
  if (total.high < log(-maxLoss)) return { verdict: 'worse' }
  const doubt = Object.keys(each).find((name) => each[name].mean < log(-maxLoss))
  return doubt ? { verdict: 'unclear', scenario: doubt } : { verdict: 'as-good' }
}

/** Whether every round gave the very same ratios. */
export const isFlat = (rounds) => rounds.every((round) => Object.keys(round).every((name) => round[name] === rounds[0][name]))

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
}
