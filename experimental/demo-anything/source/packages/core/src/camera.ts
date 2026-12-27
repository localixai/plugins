/**
 * The camera, planned from the timeline alone: it comes in on the action (a click, the box being
 * typed into), holds while actions follow close together, pans between nearby ones and goes back
 * out when things are quiet or the whole view changes (scroll, navigation). The plan is three
 * ramps — the crop's centre and its width — eased with a curve that starts and stops without a
 * jolt. A crop is always inside the frame: every planned crop is, and a blend of two is too.
 */
import type { ShotPlan, Timeline } from '@demo/contracts'

import type { Crop } from './fit.ts'
import type { Ramp, RampStep } from './ramp.ts'
import { rampAt } from './ramp.ts'
import type { CameraOptions } from './shots.ts'
import { CAMERA_DEFAULTS, isWide, shotsOf } from './shots.ts'

export type { CameraOptions } from './shots.ts'
export { CAMERA_DEFAULTS } from './shots.ts'

export interface Camera {
  readonly cx: Ramp
  readonly cy: Ramp
  readonly width: Ramp
}

/** The earliest wide event after `t`, which ends any hold. */
const nextWide = (timeline: Timeline, t: number): number =>
  timeline.events.find((event) => isWide(event) && event.at >= t)?.at ?? Infinity

interface Move {
  readonly start: number
  readonly end: number
  readonly to: Crop
}

/** The shortest move: a pan squeezed between two close actions still reads as a move. */
const MIN_MOVE_MS = 350

/**
 * Moves in time order, none overlapping. A move into a shot starts after the last shot's last
 * action and lands before the shot's first, shortened to fit the gap between them, so the camera
 * is still whenever something happens on screen. A shot with no crop is wide: the camera goes
 * back out for it.
 */
const movesOf = (
  timeline: Timeline,
  options: CameraOptions,
  shots: readonly ShotPlan[],
): Move[] => {
  const wide: Crop = { cx: timeline.width / 2, cy: timeline.height / 2, width: timeline.width }
  const moves: Move[] = []
  let free = 0
  let after = -Infinity
  let current = wide
  const go = (start: number, to: Crop, length = options.moveMs): void => {
    const begin = Math.max(start, free)
    if (to.cx === current.cx && to.cy === current.cy && to.width === current.width) return
    moves.push({ start: begin, end: begin + length, to })
    free = begin + length
    current = to
  }
  shots.forEach((shot, index) => {
    const earliest = Math.max(free, after + 50)
    after = shot.end
    const room = shot.start - 50 - earliest
    const length = Math.max(MIN_MOVE_MS, Math.min(options.moveMs, room))
    go(Math.max(shot.start - length - 50, earliest), shot.crop ?? wide, length)
    const release = Math.min(shot.end + options.holdMs, nextWide(timeline, shot.end) - 50)
    const next = shots[index + 1]
    const panSoon = next && next.start - options.moveMs - 50 - release < 600
    if (!panSoon) go(release, wide)
  })
  return moves
}

const ramp = (initial: number, moves: readonly Move[], pick: (crop: Crop) => number): Ramp => {
  const steps: RampStep[] = []
  let value = initial
  for (const move of moves) {
    const target = pick(move.to)
    steps.push({ start: move.start, end: move.end, delta: target - value })
    value = target
  }
  return { initial, easing: 'smoother', steps }
}

/** The closest an edit's own shot may come: four times. */
const MAX_PLANNED_ZOOM = 4

const clamp = (value: number, half: number, size: number): number =>
  Math.min(size - half, Math.max(half, value))

/** A planned crop made to fit: no closer than four times, wholly inside the view. */
const inside = (crop: Crop, timeline: Timeline): Crop => {
  const width = Math.min(timeline.width, Math.max(timeline.width / MAX_PLANNED_ZOOM, crop.width))
  const height = (width * timeline.height) / timeline.width
  return {
    cx: clamp(crop.cx, width / 2, timeline.width),
    cy: clamp(crop.cy, height / 2, timeline.height),
    width,
  }
}

/** The shots the camera plans by itself: where an edit's own list starts from. */
export const autoShots = (timeline: Timeline, options: CameraOptions): ShotPlan[] =>
  shotsOf(timeline, options).map(({ start, end, crop }) => ({
    start,
    end,
    ...(crop ? { crop } : {}),
  }))

/**
 * The camera: from the automatic shots, or from an edit's own (time order, each crop made to fit
 * inside the view). Moves are timed the same way either way, so the camera is still while the
 * actions inside a shot happen.
 */
export const planCamera = (
  timeline: Timeline,
  options: CameraOptions = CAMERA_DEFAULTS,
  plan?: readonly ShotPlan[],
): Camera => {
  const shots = plan
    ? plan
        .toSorted((a, b) => a.start - b.start)
        .map((shot) => ({ ...shot, ...(shot.crop ? { crop: inside(shot.crop, timeline) } : {}) }))
    : autoShots(timeline, options)
  const moves = movesOf(timeline, options, shots)
  return {
    cx: ramp(timeline.width / 2, moves, (crop) => crop.cx),
    cy: ramp(timeline.height / 2, moves, (crop) => crop.cy),
    width: ramp(timeline.width, moves, (crop) => crop.width),
  }
}

/** The crop at `t` (ms), in viewport pixels. */
export const cameraAt = (camera: Camera, t: number): Crop => ({
  cx: rampAt(camera.cx, t),
  cy: rampAt(camera.cy, t),
  width: rampAt(camera.width, t),
})
