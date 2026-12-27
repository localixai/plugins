/**
 * An edit read and applied (LS-TS-3: the adapter reads `edit.json`, this decides what it means).
 * `autoEdit` spells out the edit a take gets by itself; `resolveEdit` lays an agent's edit over
 * it, part by part. Every number is checked against a range, and an unknown key is a problem, so
 * a typo is reported instead of quietly ignored.
 */
import type {
  CameraTaste,
  CaptionLife,
  CaptionPlace,
  CutTaste,
  Edit,
  Mark,
  Output,
  Result,
  ShotPlan,
  Timeline,
} from '@demo/contracts'
import { ASPECTS, CAPTION_PLACES, err, ok } from '@demo/contracts'

import { autoShots } from './camera.ts'
import { LIFE_DEFAULTS } from './marks.ts'
import { EDIT_DEFAULTS } from './retime.ts'
import { CAMERA_DEFAULTS } from './shots.ts'

/** What a take holds that an edit may change: its marks, its title and its output. */
export interface TakeBase {
  readonly timeline: Timeline
  readonly output: Output
  readonly title?: string | undefined
  readonly titleMs: number
}

/** An edit with every part decided. */
export interface Resolved {
  readonly camera: CameraTaste
  /** The edit's own shots; none: the camera plans them. */
  readonly shots?: readonly ShotPlan[] | undefined
  readonly cuts: CutTaste
  readonly life: CaptionLife
  readonly places: readonly CaptionPlace[]
  readonly marks: readonly Mark[]
  readonly title?: string | undefined
  readonly titleMs: number
  readonly output: Output
}

export const resolveEdit = (edit: Edit, base: TakeBase): Resolved => {
  const output = { ...base.output, ...edit.output }
  const title = edit.title === null ? undefined : (edit.title ?? base.title)
  return {
    camera: { ...CAMERA_DEFAULTS, maxZoom: output.zoom, ...edit.camera },
    shots: edit.shots,
    cuts: { ...EDIT_DEFAULTS, ...edit.cuts },
    life: { ...LIFE_DEFAULTS, ...edit.captions?.life },
    places: edit.captions?.places ?? [],
    marks: edit.captions?.marks ?? base.timeline.marks,
    title,
    titleMs: edit.titleMs ?? base.titleMs,
    output,
  }
}

/** The edit a take gets by itself, every value spelled out: the start of an agent's own. */
export const autoEdit = (base: TakeBase): Edit => {
  const plan = resolveEdit({}, base)
  return {
    camera: plan.camera,
    shots: autoShots(base.timeline, plan.camera),
    cuts: plan.cuts,
    captions: {
      life: plan.life,
      places: plan.marks.map(() => 'auto'),
      marks: plan.marks,
    },
    title: plan.title ?? null,
    titleMs: plan.titleMs,
    output: plan.output,
  }
}

type Raw = Record<string, unknown>
const isRecord = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const num = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

type Ranges = Readonly<Record<string, readonly [number, number]>>

const CAMERA: Ranges = {
  maxZoom: [1, 4],
  minZoom: [1, 4],
  groupZoom: [1, 4],
  joinMs: [0, 60_000],
  holdMs: [0, 60_000],
  moveMs: [100, 10_000],
  lookWidth: [0, 1],
  lookHeight: [0, 1],
}
const CUTS: Ranges = {
  keepMs: [0, 60_000],
  edgeMs: [0, 10_000],
  fastMs: [0, 600_000],
  speed: [1, 64],
}
const LIFE: Ranges = { base: [0, 30_000], perChar: [0, 1000], min: [0, 30_000] }
const OUTPUT: Ranges = {
  size: [360, 2160],
  fps: [12, 60],
  zoom: [1, 4],
  gifWidth: [240, 1920],
  gifMaxBytes: [100_000, 100_000_000],
}

/** An object of numbers, each known and in its range. */
const numbers = (raw: unknown, ranges: Ranges, path: string, problems: string[]): Raw => {
  if (!isRecord(raw)) {
    problems.push(`${path}: an object of ${Object.keys(ranges).join(', ')}`)
    return {}
  }
  for (const [key, value] of Object.entries(raw)) {
    const range = ranges[key]
    if (!range) problems.push(`${path}.${key}: unknown; known: ${Object.keys(ranges).join(', ')}`)
    else if (!num(value) || value < range[0] || value > range[1])
      problems.push(`${path}.${key}: a number from ${range[0]} to ${range[1]}`)
  }
  return raw
}

const parseShot = (raw: unknown, path: string, problems: string[]): void => {
  if (!isRecord(raw) || !num(raw['start']) || !num(raw['end']) || raw['end'] < raw['start'])
    problems.push(`${path}: {start, end, crop?} in recording ms, end after start`)
  else if (raw['crop'] !== undefined)
    numbers(
      raw['crop'],
      { cx: [0, 10_000], cy: [0, 10_000], width: [1, 10_000] },
      `${path}.crop`,
      problems,
    )
}

const parseMark = (raw: unknown, path: string, problems: string[]): void => {
  const kinds: readonly unknown[] = ['caption', 'chapter']
  const fine =
    isRecord(raw) &&
    kinds.includes(raw['kind']) &&
    typeof raw['text'] === 'string' &&
    num(raw['at']) &&
    (raw['until'] === undefined || num(raw['until'])) &&
    (raw['hold'] === undefined || typeof raw['hold'] === 'boolean')
  if (!fine) problems.push(`${path}: {kind: caption|chapter, text, at, until?, hold?}`)
}

const list = (raw: unknown, path: string, problems: string[], each: typeof parseShot): void => {
  if (!Array.isArray(raw)) problems.push(`${path}: a list`)
  else raw.forEach((item, i) => each(item, `${path}[${i}]`, problems))
}

/** One of the places a caption can take. */
const isPlace = (place: unknown): boolean => (CAPTION_PLACES as readonly unknown[]).includes(place)

const parseCaptions = (raw: unknown, problems: string[]): void => {
  if (!isRecord(raw)) return void problems.push('captions: an object of life, places, marks')
  const known = ['life', 'places', 'marks']
  for (const key of Object.keys(raw).filter((k) => !known.includes(k)))
    problems.push(`captions.${key}: unknown; known: ${known.join(', ')}`)
  if (raw['life'] !== undefined) numbers(raw['life'], LIFE, 'captions.life', problems)
  if (raw['marks'] !== undefined) list(raw['marks'], 'captions.marks', problems, parseMark)
  const places = raw['places']
  if (places !== undefined && !(Array.isArray(places) && places.every((place) => isPlace(place))))
    problems.push(`captions.places: a list of ${CAPTION_PLACES.join(', ')}`)
}

const parseOutput = (raw: unknown, problems: string[]): void => {
  if (!isRecord(raw)) return void problems.push('output: an object')
  const { aspect, ...rest } = raw
  if (aspect !== undefined && !(ASPECTS as readonly unknown[]).includes(aspect))
    problems.push(`output.aspect: one of ${ASPECTS.join(', ')}`)
  numbers(rest, OUTPUT, 'output', problems)
}

/** Each top-level part and how it is checked. */
const PARTS: Readonly<Record<string, (raw: unknown, problems: string[]) => void>> = {
  camera: (raw, problems) => void numbers(raw, CAMERA, 'camera', problems),
  shots: (raw, problems) => list(raw, 'shots', problems, parseShot),
  cuts: (raw, problems) => void numbers(raw, CUTS, 'cuts', problems),
  captions: parseCaptions,
  title: (raw, problems) => {
    if (raw !== null && typeof raw !== 'string') problems.push('title: a text, or null for none')
  },
  titleMs: (raw, problems) => {
    if (!num(raw) || raw < 0) problems.push('titleMs: a number of ms')
  },
  output: parseOutput,
}

/** `edit.json` as an `Edit`, or every problem found in it. */
export const parseEdit = (raw: unknown): Result<Edit, readonly string[]> => {
  if (!isRecord(raw)) return err(['an edit is a JSON object'])
  const problems: string[] = []
  for (const [key, value] of Object.entries(raw)) {
    const part = PARTS[key]
    if (part) part(value, problems)
    else problems.push(`${key}: unknown; known: ${Object.keys(PARTS).join(', ')}`)
  }
  return problems.length > 0 ? err(problems) : ok(raw as Edit)
}
