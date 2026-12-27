import assert from 'node:assert/strict'
import { test } from 'node:test'
import { interval, isFlat, judgeBetter, judgeRepair, judgeSimpler, median, summarize } from '../lib/stats.mjs'
import { times } from '../lib/words.mjs'

const scenarios = [{ name: 'a', weight: 1 }, { name: 'b', weight: 1 }]
const limits = { minGain: 0.01, maxLoss: 0.05, floor: true }
const LOOKS = [5, 10, 20]

function seeded(seed) {
  let state = seed
  const uniform = () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32
    return (state + 1) / (2 ** 32 + 1)
  }
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform())
}

/** The share of tries judged better when the true gain is `gain` and runs vary by `noise`. */
function kept(gain, noise, tries, normal) {
  let count = 0
  for (let i = 0; i < tries; i++) {
    const rounds = []
    for (const look of LOOKS) {
      while (rounds.length < look) rounds.push(Object.fromEntries(scenarios.map(({ name }) => [name, Math.log(1 + gain) + noise * normal()])))
      const { verdict } = judgeBetter(summarize(rounds, scenarios), limits)
      if (verdict === 'better') count += 1
      if (verdict !== 'unclear') break
    }
  }
  return count / tries
}

test('luck alone is almost never taken for a gain, at any noise', () => {
  for (const noise of [0.01, 0.05, 0.2]) assert.ok(kept(0, noise, 4000, seeded(7)) < 0.01, `noise ${noise}`)
})

test('a real gain above the noise is found', () => {
  assert.ok(kept(0.1, 0.05, 1000, seeded(8)) > 0.95)
  assert.ok(kept(0.03, 0.01, 1000, seeded(9)) > 0.95)
})

test('one round proves nothing, and rounds that never move are known as such', () => {
  assert.equal(interval([1]).low, -Infinity)
  assert.equal(isFlat([{ a: 1, b: 2 }, { a: 1, b: 2 }]), true)
  assert.equal(isFlat([{ a: 1, b: 2 }, { a: 1, b: 3 }]), false)
})

/** What rounds with these mean gains and this spread in two scenarios sum up to. */
const rounds = (a, b, spread, n = 20) => summarize(Array.from({ length: n }, (_, i) => ({ a: a + (i % 2 ? spread : -spread), b: b + (i % 2 ? spread : -spread) })), scenarios)

test('a gain is not one while a scenario looks lost, proven or not', () => {
  assert.equal(judgeBetter(rounds(1, -0.2, 0.01), limits).verdict, 'worse-on')
  assert.deepEqual(judgeBetter(rounds(1, -0.2, 0.5), limits), { verdict: 'unclear', scenario: 'b' })
})

test('a simplification passes when nothing speaks for a loss and a large one is ruled out', () => {
  assert.equal(judgeSimpler(rounds(-0.004, -0.004, 0.04), limits).verdict, 'as-good')
  assert.equal(judgeSimpler(rounds(-0.004, -0.004, 0.4), limits).verdict, 'unclear')
  assert.equal(judgeSimpler(rounds(-0.03, -0.03, 0.01), limits).verdict, 'worse')
  assert.equal(judgeSimpler(rounds(0.2, -0.2, 0.01), limits).verdict, 'worse-on')
})

test('a repair falls only when a real loss is proven', () => {
  assert.equal(judgeRepair(rounds(-0.014, -0.014, 0.4), limits).verdict, 'as-good')
  assert.equal(judgeRepair(rounds(-0.03, -0.03, 0.01), limits).verdict, 'as-good')
  assert.equal(judgeRepair(rounds(-0.2, -0.2, 0.01), limits).verdict, 'worse-on')
  assert.equal(judgeRepair(rounds(-0.2, 0, 0.5), limits).verdict, 'unclear')
})

test('the middle of an even number of runs lies between the two in the middle', () => {
  assert.equal(median([0.99, 0.01]), 0.5)
  assert.equal(median([3, 1, 2]), 2)
})

test('the total is the weighted geometric mean', () => {
  const { total } = summarize([{ a: Math.log(4), b: Math.log(1) }], scenarios)
  assert.equal(times(total.mean), '2.00×')
})
