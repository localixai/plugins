/**
 * The camera on any timeline: every crop stays inside the frame, never closer than allowed, and
 * moves smoothly (no frame-to-frame jump bigger than a fast pan allows).
 */
import { expect, test } from 'bun:test'

import type { Timeline, TimelineEvent } from '@demo/contracts'
import * as fc from 'fast-check'

import { CAMERA_DEFAULTS, cameraAt, planCamera } from '../src/index.ts'

const W = 1280
const H = 720

const eventArb = fc.oneof(
  fc
    .record({ x: fc.integer({ min: 0, max: W }), y: fc.integer({ min: 0, max: H }) })
    .map((p) => (at: number): TimelineEvent => ({ on: 'click', at, point: p })),
  fc
    .record({
      x: fc.integer({ min: 0, max: W - 40 }),
      y: fc.integer({ min: 0, max: H - 20 }),
      width: fc.integer({ min: 20, max: 900 }),
      height: fc.integer({ min: 16, max: 300 }),
      ms: fc.integer({ min: 100, max: 4000 }),
    })
    .map((b) => (at: number): TimelineEvent => ({
      on: 'type',
      at,
      end: at + b.ms,
      box: {
        x: b.x,
        y: b.y,
        width: Math.min(b.width, W - b.x),
        height: Math.min(b.height, H - b.y),
      },
    })),
  fc.constant((at: number): TimelineEvent => ({ on: 'scroll', at, end: at + 500 })),
  fc
    .record({
      x: fc.integer({ min: 0, max: W - 40 }),
      y: fc.integer({ min: 0, max: H - 20 }),
      width: fc.integer({ min: 20, max: 600 }),
      height: fc.integer({ min: 14, max: 200 }),
      ms: fc.integer({ min: 300, max: 1500 }),
    })
    .map((b) => (at: number): TimelineEvent => ({
      on: 'look',
      at,
      end: at + b.ms,
      box: {
        x: b.x,
        y: b.y,
        width: Math.min(b.width, W - b.x),
        height: Math.min(b.height, H - b.y),
      },
    })),
  fc
    .record({ x: fc.integer({ min: 0, max: W }), y: fc.integer({ min: 0, max: H }) })
    .map((p) => (at: number): TimelineEvent => ({ on: 'click', at, point: p, zoom: false })),
)

const timelineArb = fc
  .array(fc.tuple(fc.integer({ min: 50, max: 5000 }), eventArb), { maxLength: 14 })
  .map((items): Timeline => {
    let t = 500
    const events = items.map(([gap, make]) => {
      t += gap
      return make(t)
    })
    return { duration: t + 3000, width: W, height: H, scale: 2, events, marks: [] }
  })

test('every crop is inside the frame and no closer than the most zoom', () => {
  fc.assert(
    fc.property(timelineArb, (timeline) => {
      const camera = planCamera(timeline)
      for (let t = 0; t <= timeline.duration; t += 50) {
        const crop = cameraAt(camera, t)
        const height = (crop.width * H) / W
        expect(crop.width).toBeLessThanOrEqual(W + 1e-6)
        expect(crop.width).toBeGreaterThanOrEqual(W / CAMERA_DEFAULTS.maxZoom - 1e-6)
        expect(crop.cx - crop.width / 2).toBeGreaterThanOrEqual(-1e-6)
        expect(crop.cx + crop.width / 2).toBeLessThanOrEqual(W + 1e-6)
        expect(crop.cy - height / 2).toBeGreaterThanOrEqual(-1e-6)
        expect(crop.cy + height / 2).toBeLessThanOrEqual(H + 1e-6)
      }
    }),
  )
})

test('the camera never jumps: a frame moves it at most 1/20 of the view', () => {
  fc.assert(
    fc.property(timelineArb, (timeline) => {
      const camera = planCamera(timeline)
      let last = cameraAt(camera, 0)
      for (let t = 1000 / 60; t <= timeline.duration; t += 1000 / 60) {
        const crop = cameraAt(camera, t)
        expect(Math.abs(crop.cx - last.cx)).toBeLessThan(W / 20)
        expect(Math.abs(crop.width - last.width)).toBeLessThan(W / 20)
        last = crop
      }
    }),
  )
})

test('a quiet timeline keeps the camera wide', () => {
  const timeline: Timeline = {
    duration: 5000,
    width: W,
    height: H,
    scale: 2,
    events: [],
    marks: [],
  }
  expect(cameraAt(planCamera(timeline), 2500)).toEqual({ cx: W / 2, cy: H / 2, width: W })
})

test('an action marked zoom: false leaves the camera wide', () => {
  const timeline: Timeline = {
    duration: 8000,
    width: W,
    height: H,
    scale: 2,
    events: [{ on: 'click', at: 2000, point: { x: 1000, y: 600 }, zoom: false }],
    marks: [],
  }
  expect(cameraAt(planCamera(timeline), 2000).width).toBe(W)
})

test('a click zooms in on it and the camera goes back out after', () => {
  const timeline: Timeline = {
    duration: 8000,
    width: W,
    height: H,
    scale: 2,
    events: [{ on: 'click', at: 2000, point: { x: 1000, y: 600 } }],
    marks: [],
  }
  const camera = planCamera(timeline)
  expect(cameraAt(camera, 2000).width).toBeCloseTo(W / CAMERA_DEFAULTS.maxZoom, 3)
  expect(cameraAt(camera, 7000).width).toBe(W)
})

/** Timelines whose actions leave at least 500 ms between one's end and the next one's start. */
const spacedArb = fc
  .array(fc.tuple(fc.integer({ min: 500, max: 5000 }), eventArb), { minLength: 2, maxLength: 12 })
  .map((items): Timeline => {
    let t = 0
    const events = items.map(([gap, make]) => {
      const event = make(t + gap)
      t = 'end' in event ? event.end : event.at
      return event
    })
    return { duration: t + 3000, width: W, height: H, scale: 2, events, marks: [] }
  })

test('the camera holds still through every action when actions are spaced', () => {
  fc.assert(
    fc.property(spacedArb, (timeline) => {
      const camera = planCamera(timeline)
      const moving = (t: number): boolean =>
        [camera.cx, camera.cy, camera.width].some((ramp) =>
          ramp.steps.some((step) => step.delta !== 0 && step.start < t && t < step.end),
        )
      for (const event of timeline.events) {
        // A scroll changes the whole view; an action marked zoom: false is not the camera's.
        if (event.on === 'scroll' || 'zoom' in event) continue
        expect(moving(event.at)).toBe(false)
        expect(moving('end' in event ? event.end : event.at)).toBe(false)
      }
    }),
  )
})
