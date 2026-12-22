/**
 * The geometry detectors' rules: what a page measured of itself becomes a finding or not. Small
 * targets count only on a finger's screen, a bar's controls only in a safe area the page asked to
 * cover, and a long list of one kind is cut to a few and a count.
 */
import { expect, test } from 'bun:test'

import type { Detector } from '@test-anything/contracts'
import { ALL_DETECTORS } from '@test-anything/contracts'
import type { GeometryFacts } from '@test-anything/core'
import { geometryDetections } from '@test-anything/core'

const FACTS: GeometryFacts = {
  touch: true,
  height: 800,
  insets: { top: 59, bottom: 34 },
  cover: true,
  hidden: 0,
  targets: [],
  clipped: [],
  covered: [],
  bars: [],
}

const run = (facts: Partial<GeometryFacts>, kinds: readonly Detector[] = ALL_DETECTORS) =>
  geometryDetections(
    { ...FACTS, ...facts },
    { page: '/cart', kinds: new Set(kinds), minTarget: 44 },
  )

test('a target under 44 px is found on a touch screen and ignored with a mouse', () => {
  const targets = [{ what: 'button "Buy"', width: 30, height: 40 }]
  expect(run({ targets }).map((d) => d.kind)).toEqual(['small-target'])
  expect(run({ targets, touch: false })).toEqual([])
  expect(run({ targets: [{ what: 'button "Buy"', width: 44, height: 44 }] })).toEqual([])
})

test('a finding says where it is and what size, so one page is one defect', () => {
  const [found] = run({ targets: [{ what: 'button "Buy"', width: 30.4, height: 40 }] })
  expect(found?.subject).toBe('button "Buy" is 30×40 px, under 44×44 on /cart')
  expect(found?.page).toBe('/cart')
})

test('a detector that is not asked for finds nothing', () => {
  const clipped = [{ what: 'span "Long"', axis: 'x' as const, shown: 96, needed: 241 }]
  expect(run({ clipped }, ['overflow'])).toEqual([])
  expect(run({ clipped }, ['clipped-text'])).toHaveLength(1)
})

test('a bar control in the home indicator area is found only when the page covers the screen', () => {
  const bars = [
    {
      what: 'nav "Main"',
      edge: 'bottom' as const,
      controls: [
        { what: 'a "Home"', top: 744, bottom: 792 },
        { what: 'a "Up"', top: 700, bottom: 740 },
      ],
    },
  ]
  const found = run({ bars })
  expect(found.map((d) => d.kind)).toEqual(['safe-area'])
  expect(found[0]?.subject).toContain('a control of the bottom bar nav "Main"')
  expect(found[0]?.subject).toContain('26 px into the 34 px home indicator')
  expect(run({ bars, cover: false })).toEqual([])
  expect(run({ bars, insets: { top: 0, bottom: 0 } })).toEqual([])
})

test('content under a bar is a finding whatever the device', () => {
  const covered = [{ what: 'p "The end"', bar: 'nav "Main"', edge: 'bottom' as const, hidden: 16 }]
  const found = run({ covered, touch: false })
  expect(found[0]?.subject).toBe(
    'p "The end" is 16 px under the bottom bar nav "Main" at the end of the page on /cart',
  )
})

test('a long list of one kind is cut to five and one line that counts the rest', () => {
  const targets = Array.from({ length: 9 }, (_, at) => ({
    what: `a "L${at}"`,
    width: 20,
    height: 20,
  }))
  const found = run({ targets })
  expect(found).toHaveLength(6)
  expect(found.at(-1)?.subject).toBe('and 4 more of this kind on /cart')
})
