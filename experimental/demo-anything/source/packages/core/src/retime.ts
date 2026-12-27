/**
 * The edit: which stretches of the recording are dead time (waiting for a page to load or an
 * element to appear) and how they are shortened. A short wait plays faster; a long one keeps a
 * moment at each end and loses its middle. Everything else plays as filmed. The result maps a
 * recording time to a film time, monotonic and continuous, so captions placed on the recording
 * land where they belong in the film.
 */
import type { CutTaste, Timeline, TimelineEvent } from '@demo/contracts'

export interface Span {
  readonly start: number
  readonly end: number
  /** How many times faster it plays; `Infinity` cuts it. */
  readonly speed: number
}

/** How dead time is shortened (an edit may change it). */
export type EditOptions = CutTaste

export const EDIT_DEFAULTS: EditOptions = { keepMs: 600, edgeMs: 220, fastMs: 1800, speed: 4 }

/** Which kinds of event are dead time, typed over the union so a new kind must be decided. */
const DEAD: { readonly [K in TimelineEvent['on']]: boolean } = {
  wait: true,
  navigate: true,
  move: false,
  click: false,
  type: false,
  press: false,
  scroll: false,
  pause: false,
  look: false,
}

const isDead = (event: TimelineEvent): event is Extract<TimelineEvent, { end: number }> =>
  'end' in event && DEAD[event.on]

/** Dead spans, merged where they touch, in time order. */
const deadSpans = (timeline: Timeline): { start: number; end: number }[] => {
  const spans = timeline.events
    .filter(isDead)
    .map((event) => ({ start: event.at, end: event.end }))
    .toSorted((a, b) => a.start - b.start)
  const merged: { start: number; end: number }[] = []
  for (const span of spans) {
    const last = merged.at(-1)
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end)
    else merged.push({ ...span })
  }
  return merged
}

export const planEdit = (timeline: Timeline, options: EditOptions = EDIT_DEFAULTS): Span[] =>
  deadSpans(timeline).flatMap((span) => {
    const length = span.end - span.start
    if (length < options.keepMs) return []
    const inner = { start: span.start + options.edgeMs, end: span.end - options.edgeMs }
    return [{ ...inner, speed: length <= options.fastMs ? options.speed : Infinity }]
  })

/** How much of a span's length the film loses. */
const loss = (span: Span): number => 1 - 1 / span.speed

/** The film time (ms) of recording time `t` (ms). */
export const filmTime = (spans: readonly Span[], t: number): number =>
  spans.reduce(
    (film, span) =>
      film - loss(span) * Math.min(Math.max(t - span.start, 0), span.end - span.start),
    t,
  )

/** The same map as an ffmpeg expression of `T` in seconds, for `setpts`. */
export const filmTimeExpr = (spans: readonly Span[]): string =>
  [
    'T',
    ...spans.map((span) => {
      const start = (span.start / 1000).toFixed(4)
      const length = ((span.end - span.start) / 1000).toFixed(4)
      return `${loss(span).toFixed(6)}*clip(T-${start},0,${length})`
    }),
  ].join('-')

/** Frames to drop: inside a cut span. As an ffmpeg `select` expression of `t`. */
export const keepExpr = (spans: readonly Span[]): string => {
  const cuts = spans.filter((span) => span.speed === Infinity)
  if (cuts.length === 0) return '1'
  const inside = cuts.map(
    (span) => `between(t,${(span.start / 1000).toFixed(4)},${(span.end / 1000).toFixed(4)})`,
  )
  return `not(${inside.join('+')})`
}
