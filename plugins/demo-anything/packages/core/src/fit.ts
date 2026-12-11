/**
 * Framing that never cuts: the crop for a shot is the closest one to the wanted framing that
 * holds the wanted box and leaves every atom (a line of text, a control) wholly inside the frame
 * or wholly outside it. The search goes from the preferred zoom down; at each zoom it tries the
 * crop tops where an atom ends or begins, and for each top the left edges no atom forbids.
 */
import type { Box } from '@demo/contracts'

export interface View {
  readonly width: number
  readonly height: number
}

/** A crop as its centre and width; its height keeps the view's shape. */
export interface Crop {
  readonly cx: number
  readonly cy: number
  readonly width: number
}

export interface FitRequest {
  /** What the frame must hold. */
  readonly want: Box
  /** Where the frame's centre would ideally be. */
  readonly centre: { readonly x: number; readonly y: number }
  /** The zoom to try first; the others follow nearest first, between `minZoom` and `maxZoom`. */
  readonly zoom: number
  readonly minZoom: number
  readonly maxZoom: number
  readonly atoms: readonly Box[]
}

/** How far apart (px) two pieces of one line may be and still count as one line. */
const JOIN_GAP = 10
/** Room kept between a frame's edge and an atom it passes by. */
const PAD = 2
const ZOOM_STEP = 0.02

const right = (box: Box): number => box.x + box.width
const bottom = (box: Box): number => box.y + box.height

const sameLine = (a: Box, b: Box): boolean => {
  const overlap = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y)
  const near = b.x - right(a) <= JOIN_GAP && a.x - right(b) <= JOIN_GAP
  return overlap > Math.min(a.height, b.height) * 0.5 && near
}

const join = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(right(a), right(b)) - x,
    height: Math.max(bottom(a), bottom(b)) - y,
  }
}

/**
 * Pieces of text that sit on one line, close together (a word in bold, a link in a sentence),
 * joined into one atom: a frame may pass between lines, never through one.
 */
export const lineAtoms = (rects: readonly Box[]): Box[] => {
  const sorted = rects.toSorted((a, b) => a.y - b.y || a.x - b.x)
  const lines: Box[] = []
  for (const rect of sorted) {
    const index = lines.findIndex((line) => sameLine(line, rect))
    const line = lines[index]
    if (line) lines[index] = join(line, rect)
    else lines.push(rect)
  }
  return lines
}

/** Whether a crop cuts `atom`: it covers part of it, not all and not none. */
export const cuts = (crop: Box, atom: Box): boolean => {
  const overlapX = Math.min(right(crop), right(atom)) - Math.max(crop.x, atom.x)
  const overlapY = Math.min(bottom(crop), bottom(atom)) - Math.max(crop.y, atom.y)
  if (overlapX <= 0.5 || overlapY <= 0.5) return false
  const inside =
    atom.x >= crop.x - 0.5 &&
    atom.y >= crop.y - 0.5 &&
    right(atom) <= right(crop) + 0.5 &&
    bottom(atom) <= bottom(crop) + 0.5
  return !inside
}

export const cropBox = (crop: Crop, view: View): Box => {
  const height = (crop.width * view.height) / view.width
  return { x: crop.cx - crop.width / 2, y: crop.cy - height / 2, width: crop.width, height }
}

type Interval = readonly [number, number]

/** The point of [lo, hi] closest to `ideal` outside every open interval in `banned`. */
const nearestAllowed = (
  lo: number,
  hi: number,
  banned: Interval[],
  ideal: number,
): number | undefined => {
  if (lo > hi) return undefined
  const merged: Interval[] = []
  for (const [a, b] of banned.toSorted((p, q) => p[0] - q[0])) {
    const last = merged.at(-1)
    if (last && a < last[1]) merged[merged.length - 1] = [last[0], Math.max(last[1], b)]
    else merged.push([a, b])
  }
  let best: number | undefined
  let start = lo
  const consider = (from: number, to: number): void => {
    if (from > to) return
    const x = Math.min(to, Math.max(from, ideal))
    if (best === undefined || Math.abs(x - ideal) < Math.abs(best - ideal)) best = x
  }
  for (const [a, b] of merged) {
    consider(start, Math.min(a, hi))
    start = Math.max(start, b)
  }
  consider(start, hi)
  return best
}

/** The left edges at which a crop of width `w`, over the rows `top`..`top + h`, cuts nothing. */
const bannedLefts = (atoms: readonly Box[], top: number, w: number, h: number): Interval[] => {
  const banned: Interval[] = []
  for (const atom of atoms) {
    if (bottom(atom) <= top || atom.y >= top + h) continue
    const whole = atom.y >= top && bottom(atom) <= top + h && atom.width <= w
    if (whole) banned.push([atom.x - w, right(atom) - w], [atom.x, right(atom)])
    else banned.push([atom.x - w, right(atom)])
  }
  return banned
}

const pad = (box: Box, by: number): Box => ({
  x: box.x - by,
  y: box.y - by,
  width: box.width + by * 2,
  height: box.height + by * 2,
})

/** The crop at one zoom closest to the ideal centre that cuts nothing, if there is one. */
const fitAt = (
  request: FitRequest,
  view: View,
  zoom: number,
  atoms: readonly Box[],
): Crop | undefined => {
  const { want, centre } = request
  const w = view.width / zoom
  const h = view.height / zoom
  if (want.width > w || want.height > h) return undefined
  const [topLo, topHi] = [Math.max(0, bottom(want) - h), Math.min(want.y, view.height - h)]
  const [leftLo, leftHi] = [Math.max(0, right(want) - w), Math.min(want.x, view.width - w)]
  if (topLo > topHi || leftLo > leftHi) return undefined
  const idealTop = Math.min(topHi, Math.max(topLo, centre.y - h / 2))
  const idealLeft = Math.min(leftHi, Math.max(leftLo, centre.x - w / 2))
  const tops = new Set([idealTop, topLo, topHi])
  for (const atom of atoms)
    for (const top of [atom.y, bottom(atom), atom.y - h, bottom(atom) - h]) {
      if (top >= topLo && top <= topHi) tops.add(top)
    }
  let best: { top: number; left: number; cost: number } | undefined
  for (const top of tops) {
    const left = nearestAllowed(leftLo, leftHi, bannedLefts(atoms, top, w, h), idealLeft)
    if (left === undefined) continue
    const cost = Math.abs(top - idealTop) + Math.abs(left - idealLeft)
    if (!best || cost < best.cost) best = { top, left, cost }
  }
  return best && { cx: best.left + w / 2, cy: best.top + h / 2, width: w }
}

/** The best crop that holds `want` and cuts no atom, at the highest zoom that allows one. */
export const fitCrop = (request: FitRequest, view: View): Crop | undefined => {
  const reach = view.width / request.minZoom
  const near = (atom: Box): boolean =>
    right(atom) > request.want.x - reach &&
    atom.x < right(request.want) + reach &&
    bottom(atom) > request.want.y - reach &&
    atom.y < bottom(request.want) + reach
  const atoms = request.atoms.filter(near).map((atom) => pad(atom, PAD))
  for (const zoom of zoomsToTry(request, view)) {
    const crop = fitAt(request, view, zoom, atoms)
    if (crop) return crop
  }
  return undefined
}

/**
 * The zooms worth trying, nearest the preferred first (a closer one before a wider one at the
 * same distance): up to the closest that still holds `want`, down to the least worth zooming for.
 */
const zoomsToTry = (request: FitRequest, view: View): number[] => {
  const tightest = Math.min(
    request.maxZoom,
    view.width / request.want.width,
    view.height / request.want.height,
  )
  const zooms = [request.zoom]
  for (let step = 1; ; step += 1) {
    const up = request.zoom + step * ZOOM_STEP
    const down = request.zoom - step * ZOOM_STEP
    const more = up <= tightest + 1e-9
    const less = down >= request.minZoom - 1e-9
    if (!more && !less) return zooms
    if (more) zooms.push(up)
    if (less) zooms.push(down)
  }
}
