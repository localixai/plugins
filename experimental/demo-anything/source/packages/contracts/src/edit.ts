/**
 * An edit: how a filmed take is cut into a film. `demo-anything edit <take>` prints the one it
 * would make by itself, every value spelled out; an agent changes any part and renders the take
 * again with `render <take> --edit edit.json`, with no new filming. A part left out keeps the
 * automatic choice. Times are recording ms (the take's `timeline.json`), boxes viewport pixels.
 */
import type { Mark } from './timeline.ts'
import type { Output } from './scenario.ts'

/** Where the camera stands from `start` to `end`: a crop of the view, or wide when none. */
export interface ShotPlan {
  readonly start: number
  readonly end: number
  /** The crop's centre and width in viewport pixels; its height follows the view's shape. */
  readonly crop?: { readonly cx: number; readonly cy: number; readonly width: number }
}

/** The camera's taste, the numbers the automatic shots are planned with. */
export interface CameraTaste {
  /** The closest the camera comes (1 never zooms). */
  readonly maxZoom: number
  /** Below this a shot is not worth zooming for. */
  readonly minZoom: number
  /** A group (a row, a form) is framed whole when it allows at least this zoom. */
  readonly groupZoom: number
  /** Actions closer than this (ms) share one shot. */
  readonly joinMs: number
  /** How long the camera stays after a shot's last action (ms). */
  readonly holdMs: number
  /** How long a move in or out takes (ms). */
  readonly moveMs: number
  /** A hovered or scrolled-to target wider or taller than this share of the view is not zoomed. */
  readonly lookWidth: number
  readonly lookHeight: number
}

/** How dead time (loads, waits) is shortened. */
export interface CutTaste {
  /** Waits shorter than this (ms) play as filmed. */
  readonly keepMs: number
  /** Kept at each end of a long wait (ms). */
  readonly edgeMs: number
  /** Waits up to this long (ms) play faster; longer ones lose their middle. */
  readonly fastMs: number
  /** How many times faster a short wait plays. */
  readonly speed: number
}

/** A caption's reading time when its author gave none: `max(min, base + perChar × length)`. */
export interface CaptionLife {
  readonly base: number
  readonly perChar: number
  readonly min: number
}

/** `auto` finds a place that covers nothing in view; `band` puts every caption below the picture. */
export const CAPTION_PLACES = ['auto', 'bottom', 'top', 'band'] as const
export type CaptionPlace = (typeof CAPTION_PLACES)[number]

export interface Edit {
  readonly camera?: Partial<CameraTaste>
  /** The camera's whole plan, in time order; given, it replaces the automatic shots. `[]` stays wide. */
  readonly shots?: readonly ShotPlan[]
  readonly cuts?: Partial<CutTaste>
  readonly captions?: {
    readonly life?: Partial<CaptionLife>
    /** One place per caption, in order; missing ones are `auto`. */
    readonly places?: readonly CaptionPlace[]
    /** Every caption and chapter, replacing the scenario's: new words or new times. */
    readonly marks?: readonly Mark[]
  }
  /** The title card's text; `null` drops it. */
  readonly title?: string | null
  /** How long the title card shows (recording ms). */
  readonly titleMs?: number
  /** The film's frame, size, rate, zoom ceiling and GIF limits, over the take's own. */
  readonly output?: Partial<Output>
}
