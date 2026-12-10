/** The edit's time map: monotonic, starting at zero, never longer than the recording. */
import { expect, test } from 'bun:test'

import type { Timeline, TimelineEvent } from '@demo/contracts'
import * as fc from 'fast-check'

import { filmTime, filmTimeExpr, planEdit } from '../src/index.ts'
import { evalExpr } from './support/expr.ts'

const timelineArb = fc
  .array(fc.tuple(fc.integer({ min: 0, max: 3000 }), fc.integer({ min: 0, max: 8000 })), {
    maxLength: 10,
  })
  .map((waits): Timeline => {
    let t = 0
    const events: TimelineEvent[] = waits.map(([gap, length]) => {
      const at = t + gap
      t = at + length
      return { on: 'wait', at, end: t }
    })
    return { duration: t + 1000, width: 100, height: 100, scale: 1, events, marks: [] }
  })

test('film time is monotonic and its printed form agrees', () => {
  fc.assert(
    fc.property(timelineArb, (timeline) => {
      const spans = planEdit(timeline)
      expect(filmTime(spans, 0)).toBe(0)
      let last = 0
      for (let t = 0; t <= timeline.duration; t += 97) {
        const film = filmTime(spans, t)
        expect(film).toBeGreaterThanOrEqual(last - 1e-9)
        expect(film).toBeLessThanOrEqual(t + 1e-9)
        expect(evalExpr(filmTimeExpr(spans), { T: t / 1000 }) * 1000).toBeCloseTo(film, 1)
        last = film
      }
    }),
  )
})

const waitFrom = (start: number, end: number): Timeline => ({
  duration: end + 500,
  width: 1,
  height: 1,
  scale: 1,
  events: [{ on: 'wait', at: start, end }],
  marks: [],
})

test('a long wait loses its middle, a short one plays faster, a blink is kept', () => {
  expect(planEdit(waitFrom(0, 300))).toEqual([])
  expect(planEdit(waitFrom(0, 1200))[0]?.speed).toBe(4)
  expect(planEdit(waitFrom(1000, 9000))[0]).toEqual({ start: 1220, end: 8780, speed: Infinity })
})
