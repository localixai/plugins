/**
 * Framing never cuts: on any page of text lines and controls, the crop the camera rests on holds
 * the action and leaves every recorded box wholly inside the frame or wholly outside it.
 */
import { expect, test } from 'bun:test'

import type { Box, Layout, Timeline } from '@demo/contracts'
import * as fc from 'fast-check'

import {
  CAMERA_DEFAULTS,
  cameraAt,
  cropBox,
  cuts,
  fitCrop,
  lineAtoms,
  planCamera,
} from '../src/index.ts'

const W = 1280
const H = 720
const VIEW = { width: W, height: H }

/**
 * A page laid out as pages are: one to three columns (a sidebar, a main pane, a panel), each a
 * stack of lines that start at the column's edge and run part of its width.
 */
const columnArb = fc.record({
  share: fc.integer({ min: 1, max: 4 }),
  lines: fc.array(
    fc.record({
      gap: fc.integer({ min: 4, max: 40 }),
      height: fc.integer({ min: 14, max: 40 }),
      fill: fc.double({ min: 0.1, max: 1, noNaN: true }),
      indent: fc.integer({ min: 0, max: 40 }),
    }),
    { minLength: 1, maxLength: 20 },
  ),
})

const pageArb = fc
  .array(columnArb, { minLength: 1, maxLength: 3 })
  .map((columns) => {
    const atoms: Box[] = []
    const total = columns.reduce((sum, column) => sum + column.share, 0)
    let left = 0
    for (const column of columns) {
      const width = (W * column.share) / total
      let y = 0
      for (const line of column.lines) {
        y += line.gap
        if (y + line.height > H) break
        const x = left + 24 + line.indent
        atoms.push({
          x,
          y,
          width: Math.max(10, (left + width - 24 - x) * line.fill),
          height: line.height,
        })
        y += line.height
      }
      left += width
    }
    return atoms
  })
  .filter((atoms) => atoms.length > 0)

const pageWithTarget = pageArb.chain((atoms) =>
  fc.record({
    atoms: fc.constant(atoms),
    index: fc.nat({ max: atoms.length - 1 }),
    rows: fc.integer({ min: 0, max: 4 }),
  }),
)

/** The target is one atom; its group is the rows around it, as wide as the widest of them. */
const layoutOf = (atoms: readonly Box[], target: Box, rows: number): Layout => {
  const near = atoms.filter((atom) => Math.abs(atom.y - target.y) <= rows * 40)
  const x = Math.min(...near.map((a) => a.x))
  const y = Math.min(...near.map((a) => a.y))
  const right = Math.max(...near.map((a) => a.x + a.width))
  const bottom = Math.max(...near.map((a) => a.y + a.height))
  return { groups: [{ x, y, width: right - x, height: bottom - y }], atoms }
}

const holds = (outer: Box, inner: Box): boolean =>
  inner.x >= outer.x - 0.5 &&
  inner.y >= outer.y - 0.5 &&
  inner.x + inner.width <= outer.x + outer.width + 0.5 &&
  inner.y + inner.height <= outer.y + outer.height + 0.5

test('a fitted crop holds what it must, stays in the view and cuts no atom', () => {
  fc.assert(
    fc.property(
      pageWithTarget,
      fc.double({ min: 1.15, max: 2.5, noNaN: true }),
      ({ atoms, index }, zoom) => {
        const want = atoms[index] as Box
        const centre = { x: want.x + want.width / 2, y: want.y + want.height / 2 }
        const crop = fitCrop({ want, centre, zoom, minZoom: 1.15, maxZoom: 2.5, atoms }, VIEW)
        if (!crop) return
        const box = cropBox(crop, VIEW)
        expect(holds({ x: 0, y: 0, width: W, height: H }, box)).toBe(true)
        expect(holds(box, want)).toBe(true)
        for (const atom of atoms) expect(cuts(box, atom)).toBe(false)
      },
    ),
  )
})

test('with nothing in the way the crop keeps the zoom asked for', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: W - 200 }),
      fc.integer({ min: 0, max: H - 60 }),
      fc.double({ min: 1.15, max: 1.6, noNaN: true }),
      (x, y, zoom) => {
        const want = { x, y, width: 200, height: 60 }
        const crop = fitCrop(
          { want, centre: { x: x + 100, y: y + 30 }, zoom, minZoom: 1.15, maxZoom: 2.5, atoms: [] },
          VIEW,
        )
        expect(crop?.width).toBeCloseTo(W / zoom, 6)
      },
    ),
  )
})

test('the camera, resting on a click, frames it and cuts no line of the page', () => {
  let runs = 0
  let zoomed = 0
  fc.assert(
    fc.property(pageWithTarget, ({ atoms, index, rows }) => {
      const target = atoms[index] as Box
      const point = { x: target.x + target.width / 2, y: target.y + target.height / 2 }
      const layout = layoutOf(atoms, target, rows)
      const timeline: Timeline = {
        duration: 6000,
        width: W,
        height: H,
        scale: 2,
        events: [{ on: 'click', at: 2000, point, box: target, layout }],
        marks: [],
      }
      const crop = cameraAt(planCamera(timeline), 2000)
      runs += 1
      if (crop.width >= W - 1e-6) return
      zoomed += 1
      const box = cropBox(crop, VIEW)
      expect(crop.width).toBeGreaterThanOrEqual(W / CAMERA_DEFAULTS.maxZoom - 1e-6)
      expect(holds(box, target)).toBe(true)
      for (const atom of atoms) expect(cuts(box, atom)).toBe(false)
    }),
    { numRuns: 400 },
  )
  // Not vacuous: on pages laid out in columns the camera does come in for most clicks.
  expect(zoomed / runs).toBeGreaterThan(0.5)
})

test('the camera, shown a hovered target, frames it, holds still and cuts no line', () => {
  let runs = 0
  let zoomed = 0
  fc.assert(
    fc.property(pageWithTarget, ({ atoms, index, rows }) => {
      const target = atoms[index] as Box
      const layout = layoutOf(atoms, target, rows)
      const look = { on: 'look' as const, at: 2000, end: 2900, box: target, layout }
      const timeline: Timeline = {
        duration: 7000,
        width: W,
        height: H,
        scale: 2,
        events: [look],
        marks: [],
      }
      const camera = planCamera(timeline)
      const crop = cameraAt(camera, look.at)
      runs += 1
      for (let t = look.at; t <= look.end; t += 50) expect(cameraAt(camera, t)).toEqual(crop)
      if (crop.width >= W - 1e-6) return
      zoomed += 1
      const box = cropBox(crop, VIEW)
      expect(holds(box, target)).toBe(true)
      for (const atom of atoms) expect(cuts(box, atom)).toBe(false)
    }),
    { numRuns: 400 },
  )
  // Not vacuous: a hover over a page in columns brings the camera in most of the time.
  expect(zoomed / runs).toBeGreaterThan(0.5)
})

test('pieces of one line join into one atom; separate lines stay apart', () => {
  const lines = lineAtoms([
    { x: 10, y: 10, width: 50, height: 18 },
    { x: 64, y: 11, width: 40, height: 17 },
    { x: 10, y: 40, width: 80, height: 18 },
  ])
  expect(lines).toEqual([
    { x: 10, y: 10, width: 94, height: 18 },
    { x: 10, y: 40, width: 80, height: 18 },
  ])
})
