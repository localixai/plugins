/**
 * Where each caption sits in the film's frame: at the bottom, else at the top, wherever it covers
 * nothing near what the film is showing — the current target and the lines and controls of the
 * group it belongs to, as the recorder saw them (glances), carried through the camera's crop at
 * every moment the caption is up. When some caption fits neither, the whole film keeps a band
 * below the picture and every caption sits in it, so none ever covers the content.
 */
import type { Box, CaptionPlace, Glance, Timeline } from '@demo/contracts'

import { contains } from './box.ts'
import type { Camera } from './camera.ts'
import { cameraAt } from './camera.ts'
import type { Frame } from './frame.ts'
import { withBand } from './frame.ts'
import type { Span } from './retime.ts'
import { filmTime } from './retime.ts'

/** A caption's sprite: its film ms, its size, and the clear margin around the visible pill. */
export interface CaptionSprite {
  readonly at: number
  readonly end: number
  readonly width: number
  readonly height: number
  readonly inset: number
}

const PLACES = ['bottom', 'top', 'band'] as const
export type Place = (typeof PLACES)[number]

export interface Placed {
  readonly place: Place
  readonly x: number
  readonly y: number
}

export interface PlaceRequest {
  readonly timeline: Timeline
  readonly camera: Camera
  readonly frame: Frame
  readonly spans: readonly Span[]
  readonly captions: readonly CaptionSprite[]
  /** The edit's place for each caption, in order; a missing one is `auto`. */
  readonly places?: readonly CaptionPlace[]
}

/** The frame (with a band when one was needed) and each caption's corner in it. */
export interface Placement {
  readonly frame: Frame
  readonly placed: readonly Placed[]
}

/** Distance of a caption from the frame's top or bottom edge, as a share of its height. */
export const EDGE = 0.045
/** How often the camera is sampled while a caption is up (ms of the recording). */
export const SAMPLE_MS = 40
/** A glance taken just after a caption's mark still describes the moment it appears. */
const LATE_MS = 250

/** The recording ms at film ms `film` (the inverse of the edit's time map, by bisection). */
export const recordingAt = (spans: readonly Span[], film: number, duration: number): number => {
  let low = 0
  let high = duration
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2
    if (filmTime(spans, mid) < film) low = mid
    else high = mid
  }
  return high
}

/**
 * What a caption must not cover at a glance: the target, and every line and control of the
 * smallest group around it that holds at least three. Nothing when no target is on screen.
 */
export const guarded = (glance: Glance): readonly Box[] => {
  const { box, layout } = glance
  if (!box) return []
  const inside = (group: Box): Box[] => layout.atoms.filter((atom) => contains(group, atom))
  const group = layout.groups
    .filter((candidate) => contains(candidate, box))
    .toSorted((p, q) => p.width * p.height - q.width * q.height)
    .find((candidate) => inside(candidate).length >= 3)
  return group ? [box, ...inside(group)] : [box]
}

/** A box of the page as it shows in the film at recording ms `t`. */
export const inFilm = (
  box: Box,
  at: number,
  input: Pick<PlaceRequest, 'timeline' | 'camera' | 'frame'>,
): Box => {
  const { timeline, frame } = input
  const crop = cameraAt(input.camera, at)
  const height = (crop.width * timeline.height) / timeline.width
  const k = frame.content.width / crop.width
  return {
    x: frame.content.x + (box.x - (crop.cx - crop.width / 2)) * k,
    y: frame.content.y + (box.y - (crop.cy - height / 2)) * k,
    width: box.width * k,
    height: box.height * k,
  }
}

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** The recording ms at which a caption up from `at` to `end` (film ms) is checked. */
export const samplesOf = (
  caption: CaptionSprite,
  spans: readonly Span[],
  duration: number,
): number[] => {
  const from = recordingAt(spans, caption.at, duration)
  const to = recordingAt(spans, caption.end, duration)
  const times: number[] = []
  for (let t = from; t < to; t += SAMPLE_MS) times.push(t)
  times.push(to)
  return times
}

/** The glance that describes recording ms `t`: the latest one taken by then. */
export const glanceAt = (glances: readonly Glance[], t: number): Glance | undefined =>
  glances.findLast((glance) => glance.at <= t + LATE_MS)

/** The visible pill of a caption whose sprite has its corner at `corner`. */
export const pillOf = (caption: CaptionSprite, corner: { x: number; y: number }): Box => ({
  x: corner.x + caption.inset,
  y: corner.y + caption.inset,
  width: caption.width - caption.inset * 2,
  height: caption.height - caption.inset * 2,
})

/** Each place over the picture: the sprite's top edge in a frame. */
const TOPS: { readonly [K in Exclude<Place, 'band'>]: (frame: Frame, height: number) => number } = {
  bottom: (frame, height) => frame.height - height - frame.height * EDGE,
  top: (frame) => frame.height * EDGE,
}

const cornerAt = (caption: CaptionSprite, frame: Frame, place: keyof typeof TOPS) => ({
  x: Math.round((frame.width - caption.width) / 2),
  y: Math.round(TOPS[place](frame, caption.height)),
})

/** A box stretched over every place it passes while the page moves up by `dy`. */
const swept = (box: Box, dy: number): Box => ({
  ...box,
  y: Math.min(box.y, box.y - dy),
  height: box.height + Math.abs(dy),
})

/**
 * What must stay clear at recording ms `t`. Glances see the page at rest; while a scroll runs, the
 * page between them slides, so the boxes seen before it are guarded over their whole way up and
 * the ones seen after it over their whole way in. Every scroll running at `t` counts: two can
 * overlap, and the one that moves the page is not always the first.
 */
const guardedAt = (timeline: Timeline, t: number): readonly Box[] => {
  const glances = timeline.glances ?? []
  const now = glanceAt(glances, t)
  const boxes: Box[] = now ? [...guarded(now)] : []
  for (const scroll of timeline.events) {
    if (!('dy' in scroll) || scroll.dy === undefined || t < scroll.at || t > scroll.end) continue
    const dy = scroll.dy
    const before = glances.findLast((glance) => glance.at <= scroll.at)
    const after = glances.find((glance) => glance.at >= scroll.end)
    if (before) boxes.push(...guarded(before).map((box) => swept(box, dy)))
    if (after) boxes.push(...guarded(after).map((box) => swept(box, -dy)))
  }
  return boxes
}

/** The first place, bottom then top, where the pill covers no guarded box at any sample. */
const freePlace = (request: PlaceRequest, caption: CaptionSprite): Placed | undefined => {
  const covered = samplesOf(caption, request.spans, request.timeline.duration).flatMap((t) =>
    guardedAt(request.timeline, t).map((box) => inFilm(box, t, request)),
  )
  for (const place of ['bottom', 'top'] as const) {
    const corner = cornerAt(caption, request.frame, place)
    const pill = pillOf(caption, corner)
    if (!covered.some((box) => overlaps(pill, box))) return { place, ...corner }
  }
  return undefined
}

/** Where one caption goes: the edit's own place over the picture, or the first free one. */
const PLACE: {
  readonly [K in CaptionPlace]: (r: PlaceRequest, c: CaptionSprite) => Placed | undefined
} = {
  auto: freePlace,
  bottom: (request, caption) => ({
    place: 'bottom',
    ...cornerAt(caption, request.frame, 'bottom'),
  }),
  top: (request, caption) => ({ place: 'top', ...cornerAt(caption, request.frame, 'top') }),
  band: () => undefined,
}

/**
 * Every caption over the picture where the edit put it or where it covers nothing; when one has
 * no such place (or the edit asked for the band), the film keeps a band below the picture and
 * every caption sits in it, so captions never jump between the picture and the band.
 */
export const placeCaptions = (request: PlaceRequest): Placement => {
  const free = request.captions.map((caption, i) =>
    PLACE[request.places?.[i] ?? 'auto'](request, caption),
  )
  const placed = free.filter((place) => place !== undefined)
  if (placed.length === free.length) return { frame: request.frame, placed }
  const band = Math.max(...request.captions.map((caption) => caption.height))
  const frame = withBand(request.frame, band)
  const top = frame.content.y + frame.content.height
  return {
    frame,
    placed: request.captions.map((caption) => ({
      place: 'band',
      x: Math.round((frame.width - caption.width) / 2),
      y: Math.round(top + (frame.height - top - caption.height) / 2),
    })),
  }
}
