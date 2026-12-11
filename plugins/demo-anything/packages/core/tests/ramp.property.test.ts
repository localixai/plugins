/** A ramp's printed expression is the ramp: the same value at every time. */
import { expect, test } from 'bun:test'

import * as fc from 'fast-check'

import type { Ramp } from '../src/index.ts'
import { rampAt, rampExpr } from '../src/index.ts'
import { evalExpr } from './support/expr.ts'

const rampArb = fc
  .record({
    initial: fc.double({ min: -2000, max: 2000, noNaN: true }),
    easing: fc.constantFrom('cubic' as const, 'smoother' as const, 'linear' as const),
    steps: fc.array(
      fc.record({
        gap: fc.integer({ min: 0, max: 3000 }),
        length: fc.integer({ min: 1, max: 2000 }),
        delta: fc.double({ min: -1500, max: 1500, noNaN: true }),
      }),
      { maxLength: 12 },
    ),
  })
  .map(({ initial, easing, steps }): Ramp => {
    let t = 0
    return {
      initial,
      easing,
      steps: steps.map(({ gap, length, delta }) => {
        const start = t + gap
        t = start + length
        return { start, end: t, delta }
      }),
    }
  })

test('the printed expression evaluates to the ramp', () => {
  fc.assert(
    fc.property(rampArb, fc.integer({ min: 0, max: 40_000 }), (ramp, ms) => {
      const printed = evalExpr(rampExpr(ramp, 't'), { t: ms / 1000 })
      expect(Math.abs(printed - rampAt(ramp, ms))).toBeLessThan(0.02)
    }),
  )
})

test('a ramp starts at its initial value and ends at the sum of its steps', () => {
  fc.assert(
    fc.property(rampArb, (ramp) => {
      const last = ramp.steps.at(-1)?.end ?? 0
      const total = ramp.steps.reduce((sum, step) => sum + step.delta, ramp.initial)
      expect(rampAt(ramp, -1)).toBeCloseTo(ramp.initial, 6)
      expect(rampAt(ramp, last + 1)).toBeCloseTo(total, 6)
    }),
  )
})
