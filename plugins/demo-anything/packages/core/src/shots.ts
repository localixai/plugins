/**
 * Shots: the timeline's actions grouped into what the camera frames together. Actions close in
 * time share a shot while one crop frames them nearly as close as each alone; a click into a field
 * belongs to the typing that follows; scrolls and navigation end a shot. Each shot's crop frames
 * the largest group around its actions that still allows a real zoom, cutting no line or control.
 */
import type { Box, CameraTaste, Layout, Timeline, TimelineEvent } from '@demo/contracts'

import { around, centreOf, contains, grow, union } from './box.ts'
import type { Crop } from './fit.ts'
import { fitCrop } from './fit.ts'

/** The camera's taste: the numbers every automatic shot is planned with (an edit may change them). */
export type CameraOptions = CameraTaste

export const CAMERA_DEFAULTS: CameraOptions = {
  maxZoom: 1.6,
  minZoom: 1.15,
  joinMs: 2600,
  holdMs: 1300,
  moveMs: 800,
  groupZoom: 1.3,
  lookWidth: 0.8,
  lookHeight: 0.6,
}

export interface Shot {
  readonly start: number
  readonly end: number
  readonly box: Box
  readonly layout: Layout
  /** Where the camera stands for this shot; none when it stays wide. */
  readonly crop: Crop | undefined
}

type Focus = {
  /** Text is being typed into the box (else it was clicked). */
  readonly typing: boolean
  readonly at: number
  readonly end: number
  readonly box: Box
  readonly layout?: Layout | undefined
}
type Role = Focus | 'wide' | undefined
type Of<K extends TimelineEvent['on']> = Extract<TimelineEvent, { on: K }>

/** What each kind of event asks of the camera: a box to frame, the whole view, or nothing. */
const ROLES: { readonly [K in TimelineEvent['on']]: (event: Of<K>) => Role } = {
  click: (e) =>
    e.zoom === false
      ? undefined
      : {
          typing: false,
          at: e.at,
          end: e.at,
          box: e.box ?? around(e.point.x, e.point.y),
          layout: e.layout,
        },
  type: (e) =>
    e.zoom === false
      ? undefined
      : { typing: true, at: e.at, end: e.end, box: e.box, layout: e.layout },
  look: (e) => ({ typing: false, at: e.at, end: e.end, box: e.box, layout: e.layout }),
  scroll: () => 'wide',
  navigate: () => 'wide',
  move: () => undefined,
  press: () => undefined,
  wait: () => undefined,
  pause: () => undefined,
}

const roleOf = (event: TimelineEvent): Role =>
  (ROLES[event.on] as (event: TimelineEvent) => Role)(event)

export const isWide = (event: TimelineEvent): boolean => roleOf(event) === 'wide'

/** How soon typing must follow a click for the click to be the one that put the caret there. */
const INTO_MS = 1000

const typesInto = (click: Focus, typing: Focus): boolean => {
  const point = centreOf(click.box)
  return (
    !click.typing &&
    typing.typing &&
    typing.at - click.at <= INTO_MS &&
    contains(grow(typing.box, 8), { ...point, width: 0, height: 0 })
  )
}

/**
 * The timeline's roles in order, a click into a field folded into the typing that follows it, so
 * the camera arrives on the field before the click instead of panning while its ripple plays.
 */
const rolesOf = (events: readonly TimelineEvent[]): Role[] => {
  const roles: Role[] = []
  for (const role of events.map(roleOf)) {
    const last = roles.at(-1)
    const fold = role !== undefined && role !== 'wide' && last && last !== 'wide'
    if (fold && typesInto(last, role)) roles[roles.length - 1] = { ...role, at: last.at }
    else if (role !== undefined) roles.push(role)
  }
  return roles
}

/** The zoom that shows `box` with room around it, or 1 when it would be too little to matter. */
const zoomFor = (box: Box, timeline: Timeline, options: CameraOptions): number => {
  const fit = Math.min(
    timeline.width / Math.max(box.width * 1.5, 1),
    timeline.height / Math.max(box.height * 2.2, 1),
  )
  const zoom = Math.min(options.maxZoom, fit)
  return zoom < options.minZoom ? 1 : zoom
}

const NO_LAYOUT: Layout = { groups: [], atoms: [] }

/** How much zoom two actions may give up to share one shot. */
const JOIN_LOSS = 0.08

const merge = (a: Layout, b: Layout, box: Box): Layout => ({
  groups: [...a.groups, ...b.groups]
    .filter((group) => contains(group, box))
    .toSorted((p, q) => p.width * p.height - q.width * q.height),
  atoms: [...a.atoms, ...b.atoms],
})

/**
 * A group as far as it holds anything: the action's box and the atoms inside the group's outline.
 * A pane is often the full height of the page with a few lines at its top; those lines are what
 * the camera frames.
 */
const contentOf = (outline: Box, box: Box, atoms: readonly Box[]): Box =>
  atoms.filter((atom) => contains(outline, atom)).reduce(union, box)

/** The zoom at which `box` fills the view with a margin around it (no closer than allowed). */
const groupZoomFor = (box: Box, timeline: Timeline, options: CameraOptions): number =>
  Math.min(options.maxZoom, timeline.width / (box.width + 64), timeline.height / (box.height + 48))

/**
 * Where the camera stands for a shot: on the largest group around the action that still allows a
 * real zoom, else the nearest group, else the action's own box; each framed so no line of text or
 * control is cut at the edge. None when nothing can be framed closer than the whole view.
 */
const shotCrop = (
  box: Box,
  layout: Layout,
  timeline: Timeline,
  options: CameraOptions,
): Crop | undefined => {
  const fit = (want: Box, zoom: number): Crop | undefined =>
    zoom < options.minZoom
      ? undefined
      : fitCrop(
          {
            want,
            centre: centreOf(want),
            zoom,
            minZoom: options.minZoom,
            maxZoom: options.maxZoom,
            atoms: layout.atoms,
          },
          timeline,
        )
  const groups = layout.groups.map((outline) => {
    const group = contentOf(outline, box, layout.atoms)
    return { group, zoom: groupZoomFor(group, timeline, options) }
  })
  const roomy = groups.filter(({ zoom }) => zoom >= options.groupZoom).at(-1)
  const nearest = groups.find(({ zoom }) => zoom >= options.minZoom)
  for (const choice of [roomy, nearest]) {
    const crop = choice && fit(grow(choice.group, 8), choice.zoom)
    if (crop) return crop
  }
  const own = zoomFor(box, timeline, options)
  return own === 1 ? undefined : fit(grow(box, 12), own)
}

/**
 * A look (a hovered or scrolled-to target) that is most of the view: there is nothing to come
 * closer to.
 */
const tooBig = (event: TimelineEvent, timeline: Timeline, options: CameraOptions): boolean =>
  event.on === 'look' &&
  (event.box.width > timeline.width * options.lookWidth ||
    event.box.height > timeline.height * options.lookHeight)

/** Groups the focus events into shots, broken by time, by framing and by any wide event. */
export const shotsOf = (timeline: Timeline, options: CameraOptions): Shot[] => {
  const shots: Shot[] = []
  let open: Shot | undefined
  for (const focus of rolesOf(timeline.events.filter((e) => !tooBig(e, timeline, options)))) {
    if (focus === 'wide' && open) shots.push(open)
    if (focus === 'wide') open = undefined
    if (focus === undefined || focus === 'wide') continue
    const next = nextShot(open, focus, timeline, options)
    if (next.closed) shots.push(next.closed)
    open = next.open
  }
  if (open) shots.push(open)
  return shots
}

/**
 * The shot after one more action: the open one grown to hold it, when it frames both nearly as
 * close as each alone and they come close together; else the open one ends and a new one starts.
 */
const nextShot = (
  open: Shot | undefined,
  focus: Focus,
  timeline: Timeline,
  options: CameraOptions,
): { open: Shot; closed?: Shot } => {
  const shot = (start: number, end: number, box: Box, layout: Layout): Shot => ({
    start,
    end,
    box,
    layout,
    crop: shotCrop(box, layout, timeline, options),
  })
  const layout = focus.layout ?? NO_LAYOUT
  const alone = shot(focus.at, focus.end, focus.box, layout)
  if (!open) return { open: alone }
  if (focus.at - open.end >= options.joinMs) return { open: alone, closed: open }
  const box = union(open.box, focus.box)
  const joined = shot(open.start, focus.end, box, merge(open.layout, layout, box))
  const zoom = (crop: Crop | undefined): number => (crop ? timeline.width / crop.width : 1)
  const keeps =
    joined.crop !== undefined &&
    zoom(joined.crop) >= Math.max(zoom(open.crop), zoom(alone.crop)) - JOIN_LOSS
  return keeps ? { open: joined } : { open: alone, closed: open }
}
