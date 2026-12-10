/**
 * Captions on any timeline: each shows for its reading time (or the author's length, or until the
 * next mark when held), never past the next mark or the film; and each sits where it covers
 * nothing near the target at any moment it is up, or the film keeps a band below the picture.
 */
import { expect, test } from 'bun:test'

import type { Box, Glance, Mark, Timeline, TimelineEvent } from '@demo/contracts'
import * as fc from 'fast-check'

import type { CaptionSprite, Frame, Span } from '../src/index.ts'
import {
  cameraAt,
  captionLife,
  captionsOf,
  glanceAt,
  guarded,
  pillOf,
  placeCaptions,
  planCamera,
  planEdit,
  samplesOf,
} from '../src/index.ts'

const W = 1280
const H = 720

const markArb = fc.record({
  gap: fc.integer({ min: 100, max: 9000 }),
  kind: fc.constantFrom<Mark['kind']>('caption', 'caption', 'chapter'),
  text: fc.string({ minLength: 1, maxLength: 70 }),
  length: fc.oneof(
    fc.constant('plain' as const),
    fc.constant('hold' as const),
    fc.integer({ min: 300, max: 6000 }),
  ),
})

const marksArb = fc.array(markArb, { maxLength: 8 }).map((items) => {
  let at = 0
  return items.map(({ gap, kind, text, length }): Mark => {
    at += gap
    if (length === 'plain') return { kind, text, at }
    return length === 'hold'
      ? { kind, text, at, hold: true }
      : { kind, text, at, until: at + length }
  })
})

test('a caption shows for its reading time, ends at the next mark, and never outlives the film', () => {
  fc.assert(
    fc.property(marksArb, fc.integer({ min: 0, max: 20_000 }), (marks, tail) => {
      const duration = (marks.at(-1)?.at ?? 0) + tail
      const shown = captionsOf(marks, [], duration)
      shown.forEach((caption, i) => {
        const mark = marks[i]
        const cut = Math.min(marks[i + 1]?.at ?? Infinity, duration)
        expect(caption.at).toBe(mark?.at ?? NaN)
        expect(caption.end).toBeGreaterThanOrEqual(caption.at)
        expect(caption.end).toBeLessThanOrEqual(cut)
        if (mark?.kind !== 'caption') return
        const life = captionLife(mark.text)
        expect(life).toBeGreaterThanOrEqual(2000)
        if (mark.hold) expect(caption.end).toBe(Math.max(caption.at, cut))
        else if (mark.until === undefined)
          expect(caption.end).toBe(Math.min(caption.at + life, cut))
      })
    }),
  )
})

const boxArb = (maxW: number, maxH: number) =>
  fc
    .record({
      x: fc.integer({ min: 0, max: W - 40 }),
      y: fc.integer({ min: 0, max: H - 20 }),
      width: fc.integer({ min: 20, max: maxW }),
      height: fc.integer({ min: 12, max: maxH }),
    })
    .map((b): Box => ({
      ...b,
      width: Math.min(b.width, W - b.x),
      height: Math.min(b.height, H - b.y),
    }))

/** A glance: a target, a few lines of text under it, and the group that holds them. */
const glanceArb = fc
  .record({
    at: fc.integer({ min: 0, max: 30_000 }),
    target: boxArb(300, 60),
    lines: fc.array(
      fc.tuple(fc.integer({ min: -200, max: 300 }), fc.integer({ min: 20, max: 500 })),
      {
        maxLength: 8,
      },
    ),
    withTarget: fc.boolean(),
  })
  .map(({ at, target, lines, withTarget }): Glance => {
    const atoms = lines.map(([dy, width], i) => ({
      x: target.x,
      y: Math.min(Math.max(target.y + dy + i * 22, 0), H - 18),
      width: Math.min(width, W - target.x),
      height: 18,
    }))
    const group = [target, ...atoms].reduce((a, b) => {
      const x = Math.min(a.x, b.x)
      const y = Math.min(a.y, b.y)
      return {
        x,
        y,
        width: Math.max(a.x + a.width, b.x + b.width) - x,
        height: Math.max(a.y + a.height, b.y + b.height) - y,
      }
    })
    return { at, ...(withTarget ? { box: target } : {}), layout: { groups: [group], atoms } }
  })

const sceneArb = fc
  .record({
    glances: fc.array(glanceArb, { minLength: 1, maxLength: 6 }),
    clicks: fc.array(fc.tuple(fc.integer({ min: 500, max: 30_000 }), boxArb(300, 60)), {
      maxLength: 4,
    }),
    scrolls: fc.array(
      fc.tuple(
        fc.integer({ min: 500, max: 30_000 }),
        fc.integer({ min: 400, max: 1400 }),
        fc.integer({ min: -900, max: 900 }),
      ),
      { maxLength: 2 },
    ),
    captions: fc.array(
      fc.record({
        at: fc.integer({ min: 0, max: 28_000 }),
        life: fc.integer({ min: 1000, max: 6000 }),
        width: fc.integer({ min: 300, max: 1500 }),
      }),
      { minLength: 1, maxLength: 4 },
    ),
  })
  .map(({ glances, clicks, scrolls, captions }) => {
    const events = [
      ...clicks.map(([at, box]): TimelineEvent => ({
        on: 'click',
        at,
        point: { x: box.x, y: box.y },
        box,
      })),
      ...scrolls.map(([at, ms, dy]): TimelineEvent => ({ on: 'scroll', at, end: at + ms, dy })),
    ].toSorted((a, b) => a.at - b.at)
    const timeline: Timeline = {
      duration: 34_000,
      width: W,
      height: H,
      scale: 2,
      events,
      marks: [],
      glances: glances.toSorted((a, b) => a.at - b.at),
    }
    const sprites = captions.map((c): CaptionSprite => ({
      at: c.at,
      end: c.at + c.life,
      width: c.width,
      height: 112,
      inset: 37,
    }))
    return { timeline, sprites }
  })

const FRAME: Frame = {
  width: 1920,
  height: 1080,
  content: { width: 1920, height: 1080, x: 0, y: 0 },
}

/** A page box as it shows in the film, computed here from the camera alone. */
const shownAt = (
  box: Box,
  t: number,
  timeline: Timeline,
  camera: ReturnType<typeof planCamera>,
): Box => {
  const crop = cameraAt(camera, t)
  const k = FRAME.content.width / crop.width
  const top = crop.cy - (crop.width * timeline.height) / timeline.width / 2
  return {
    x: (box.x - (crop.cx - crop.width / 2)) * k,
    y: (box.y - top) * k,
    width: box.width * k,
    height: box.height * k,
  }
}

/**
 * Every place a guarded box can be at recording ms `t`: where the glance in force saw it, and,
 * inside a scroll, each step of the way the boxes seen before and after it travel.
 */
const movingAt = (timeline: Timeline, t: number): Box[] => {
  const glances = timeline.glances ?? []
  const now = glanceAt(glances, t)
  const boxes = now ? [...guarded(now)] : []
  for (const event of timeline.events) {
    if (!('dy' in event) || event.dy === undefined || t < event.at || t > event.end) continue
    const dy = event.dy
    const before = glances.findLast((glance) => glance.at <= event.at)
    const after = glances.find((glance) => glance.at >= event.end)
    for (let step = 0; step <= 10; step += 1) {
      const moved = (dy * step) / 10
      for (const box of before ? guarded(before) : []) boxes.push({ ...box, y: box.y - moved })
      for (const box of after ? guarded(after) : []) boxes.push({ ...box, y: box.y + dy - moved })
    }
  }
  return boxes
}

const apart = (a: Box, b: Box): boolean =>
  a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y

/**
 * Found by the property on 2026-12-10: two scrolls overlap, and the second one moves the page.
 * Placement once guarded only the first, so a caption sat over where the page slid to.
 */
const OVERLAPPING_SCROLLS: { timeline: Timeline; sprites: CaptionSprite[] } = {
  timeline: {
    duration: 34_000,
    width: 1280,
    height: 720,
    scale: 2,
    events: [
      { on: 'scroll', at: 500, end: 900, dy: 0 },
      { on: 'scroll', at: 501, end: 901, dy: 556 },
    ],
    marks: [],
    glances: [
      { at: 0, layout: { groups: [{ x: 0, y: 0, width: 20, height: 12 }], atoms: [] } },
      {
        at: 901,
        box: { x: 0, y: 0, width: 20, height: 12 },
        layout: {
          groups: [{ x: 0, y: 0, width: 166, height: 82 }],
          atoms: [
            { x: 0, y: 64, width: 166, height: 18 },
            { x: 0, y: 22, width: 20, height: 18 },
            { x: 0, y: 44, width: 20, height: 18 },
          ],
        },
      },
    ],
  },
  sprites: [
    { at: 0, end: 1000, width: 1498, height: 112, inset: 37 },
    { at: 0, end: 1000, width: 300, height: 112, inset: 37 },
  ],
}

test('a caption covers nothing near the target while it is up, or sits in a band below the picture', () => {
  const seen = { bottom: 0, top: 0, band: 0 }
  fc.assert(
    fc.property(sceneArb, ({ timeline, sprites }) => {
      const spans: Span[] = planEdit(timeline)
      const camera = planCamera(timeline)
      const { frame, placed } = placeCaptions({
        timeline,
        camera,
        frame: FRAME,
        spans,
        captions: sprites,
      })
      expect(placed.length).toBe(sprites.length)
      sprites.forEach((sprite, i) => {
        const place = placed[i]
        if (!place) throw new Error('unplaced')
        seen[place.place] += 1
        const pill = pillOf(sprite, place)
        if (place.place === 'band') {
          expect(pill.y).toBeGreaterThanOrEqual(frame.content.y + frame.content.height)
          expect(pill.y + pill.height).toBeLessThanOrEqual(frame.height)
          return
        }
        for (const t of samplesOf(sprite, spans, timeline.duration)) {
          for (const box of movingAt(timeline, t)) {
            expect(apart(pill, shownAt(box, t, timeline, camera))).toBe(true)
          }
        }
      })
    }),
    { numRuns: 300, examples: [[OVERLAPPING_SCROLLS]] },
  )
  // Not vacuous: every outcome happens on these pages.
  expect(seen.bottom).toBeGreaterThan(0)
  expect(seen.top).toBeGreaterThan(0)
  expect(seen.band).toBeGreaterThan(0)
})
