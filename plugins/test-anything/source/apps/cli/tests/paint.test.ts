/**
 * Whether a frame has been painted: a flat frame has not, a frame with a few pixels of another
 * colour has, and a faint difference below the bar does not count.
 */
import { expect, test } from 'bun:test'

import { PNG } from 'pngjs'

import { hasContent } from '../src/web/paint.ts'

function frame(fill: number, marks: { x: number; y: number; value: number }[] = []): PNG {
  const png = new PNG({ width: 60, height: 60 })
  png.data.fill(fill)
  for (const { x, y, value } of marks) {
    const i = (y * 60 + x) * 4
    png.data.fill(value, i, i + 3)
  }
  return png
}

test('a flat frame is blank, in any colour', () => {
  expect(hasContent(frame(255))).toBe(false)
  expect(hasContent(frame(17))).toBe(false)
})

test('a frame with a real mark is painted', () => {
  const marks = Array.from({ length: 12 }, (_, at) => ({ x: at * 3, y: 30, value: 0 }))
  expect(hasContent(frame(255, marks))).toBe(true)
})

test('one stray pixel or a faint shade is not a painted page', () => {
  expect(hasContent(frame(255, [{ x: 3, y: 3, value: 0 }]))).toBe(false)
  const faint = Array.from({ length: 12 }, (_, at) => ({ x: at * 3, y: 30, value: 250 }))
  expect(hasContent(frame(255, faint))).toBe(false)
})
