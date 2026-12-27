/**
 * An agent's edit: what `autoEdit` prints parses back and renders the same plan; every part an
 * agent replaces takes effect (its own shots, a looser look bound, a caption's reading time, a
 * caption's place); and a shot list made of anything still keeps every crop inside the view.
 */
import { expect, test } from 'bun:test'

import type { Output, Timeline } from '@demo/contracts'
import * as fc from 'fast-check'

import type { TakeBase } from '../src/index.ts'
import {
  CAMERA_DEFAULTS,
  autoEdit,
  autoShots,
  cameraAt,
  captionsOf,
  parseEdit,
  placeCaptions,
  planCamera,
  resolveEdit,
} from '../src/index.ts'

const W = 1280
const H = 720
const OUTPUT: Output = {
  aspect: 'source',
  size: 720,
  fps: 60,
  zoom: 1.6,
  gifWidth: 960,
  gifMaxBytes: 8e6,
}
const base = (timeline: Timeline): TakeBase => ({
  timeline,
  output: OUTPUT,
  title: 'Notes',
  titleMs: 1200,
})

const clickAt = (at: number): Timeline => ({
  duration: 8000,
  width: W,
  height: H,
  scale: 2,
  events: [{ on: 'click', at, point: { x: 1000, y: 600 } }],
  marks: [{ kind: 'caption', text: 'Save a note', at: 1500 }],
})

test("the automatic edit parses back and resolves to the take's own plan", () => {
  const timeline = clickAt(2000)
  const printed = JSON.parse(JSON.stringify(autoEdit(base(timeline)))) as unknown
  const parsed = parseEdit(printed)
  expect(parsed.ok).toBe(true)
  if (!parsed.ok) return
  const plan = resolveEdit(parsed.value, base(timeline))
  expect(plan.camera).toEqual({ ...CAMERA_DEFAULTS, maxZoom: 1.6 })
  expect(plan.shots).toEqual(autoShots(timeline, plan.camera))
  expect(plan.title).toBe('Notes')
})

test('an edit may give every caption its own place', () => {
  expect(parseEdit({ captions: { places: ['top', 'top', 'auto', 'band', 'bottom'] } }).ok).toBe(
    true,
  )
})

test('an edit with a typo or a number out of range names every problem', () => {
  const parsed = parseEdit({
    camera: { groupzoom: 1.4, maxZoom: 9 },
    captions: { places: ['left'] },
  })
  expect(parsed.ok).toBe(false)
  if (parsed.ok) return
  expect(parsed.error.join('\n')).toContain('camera.groupzoom: unknown')
  expect(parsed.error.join('\n')).toContain('camera.maxZoom: a number from 1 to 4')
  expect(parsed.error.join('\n')).toContain('captions.places')
})

test("an agent's own shot list replaces the camera's, and [] keeps it wide", () => {
  const timeline = clickAt(2000)
  const own = planCamera(timeline, CAMERA_DEFAULTS, [
    { start: 4000, end: 5000, crop: { cx: 300, cy: 200, width: 640 } },
  ])
  expect(cameraAt(own, 4500)).toEqual({ cx: 320, cy: 200, width: 640 })
  expect(cameraAt(own, 2000).width).toBe(W)
  expect(cameraAt(planCamera(timeline, CAMERA_DEFAULTS, []), 2000).width).toBe(W)
  const thenWide = planCamera(timeline, CAMERA_DEFAULTS, [
    { start: 1000, end: 1500, crop: { cx: 300, cy: 200, width: 640 } },
    { start: 2500, end: 4000 },
  ])
  expect(cameraAt(thenWide, 1200).width).toBe(640)
  expect(cameraAt(thenWide, 2500).width).toBe(W)
})

test('a hovered target past the look bound stays wide until the bound is loosened', () => {
  const timeline: Timeline = {
    ...clickAt(0),
    events: [
      { on: 'look', at: 2000, end: 3000, box: { x: 100, y: 100, width: 1100, height: 200 } },
    ],
  }
  expect(autoShots(timeline, CAMERA_DEFAULTS)).toEqual([])
  const loose = { ...CAMERA_DEFAULTS, lookWidth: 1, maxZoom: 3, minZoom: 1.05 }
  expect(autoShots(timeline, loose)).toHaveLength(1)
})

test("a caption's reading time follows the edit's numbers", () => {
  const marks = [{ kind: 'caption', text: 'Ten chars.', at: 0 }] as const
  expect(captionsOf(marks, [], 60_000)[0]?.end).toBe(2000)
  expect(captionsOf(marks, [], 60_000, { base: 3000, perChar: 100, min: 0 })[0]?.end).toBe(4000)
})

test('a caption the edit puts on top sits on top, and band keeps every caption below the picture', () => {
  const timeline = clickAt(2000)
  const frame = { width: W, height: H, content: { width: W, height: H, x: 0, y: 0 } }
  const caption = { at: 0, end: 2000, width: 400, height: 80, inset: 10 }
  const request = { timeline, camera: planCamera(timeline), frame, spans: [], captions: [caption] }
  expect(placeCaptions({ ...request, places: ['top'] }).placed[0]?.place).toBe('top')
  const banded = placeCaptions({ ...request, places: ['band'] })
  expect(banded.placed[0]?.place).toBe('band')
  expect(banded.frame.content.height + 80).toBeLessThanOrEqual(H)
})

const shotArb = fc.record({
  start: fc.integer({ min: 0, max: 20_000 }),
  length: fc.integer({ min: 0, max: 4000 }),
  cx: fc.integer({ min: -500, max: 2000 }),
  cy: fc.integer({ min: -500, max: 1500 }),
  width: fc.integer({ min: 1, max: 3000 }),
})

test('any shot list keeps every crop inside the view and no closer than four times', () => {
  fc.assert(
    fc.property(fc.array(shotArb, { maxLength: 8 }), (shots) => {
      const timeline = { ...clickAt(2000), duration: 26_000 }
      const plan = shots.map((s) => ({
        start: s.start,
        end: s.start + s.length,
        crop: { cx: s.cx, cy: s.cy, width: s.width },
      }))
      const camera = planCamera(timeline, CAMERA_DEFAULTS, plan)
      for (let t = 0; t <= timeline.duration; t += 100) {
        const crop = cameraAt(camera, t)
        const height = (crop.width * H) / W
        expect(crop.width).toBeLessThanOrEqual(W + 1e-6)
        expect(crop.width).toBeGreaterThanOrEqual(W / 4 - 1e-6)
        expect(crop.cx - crop.width / 2).toBeGreaterThanOrEqual(-1e-6)
        expect(crop.cx + crop.width / 2).toBeLessThanOrEqual(W + 1e-6)
        expect(crop.cy - height / 2).toBeGreaterThanOrEqual(-1e-6)
        expect(crop.cy + height / 2).toBeLessThanOrEqual(H + 1e-6)
      }
    }),
  )
})
