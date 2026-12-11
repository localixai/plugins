/**
 * The timeline a recording leaves: every action with its time (ms from the first frame) and its
 * place (viewport pixels). The editor plans the camera, the cuts and the overlays from it alone,
 * so a film can be cut again without filming again.
 */
export interface Point {
  readonly x: number
  readonly y: number
}

export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * What was on screen around an action, so the camera can frame it whole: the boxes of the groups
 * the target sits in (its row, form, list, toolbar), nearest first, and every box that must never
 * be cut at the frame's edge (a line of text, a control).
 */
export interface Layout {
  readonly groups: readonly Box[]
  readonly atoms: readonly Box[]
}

export type TimelineEvent =
  /** The pointer glides from one point to another, eased. */
  | {
      readonly on: 'move'
      readonly at: number
      readonly end: number
      readonly from: Point
      readonly to: Point
    }
  /** `zoom: false`: the author asked the camera not to come in for this action. */
  | {
      readonly on: 'click'
      readonly at: number
      readonly point: Point
      readonly box?: Box
      readonly layout?: Layout
      readonly zoom?: false
    }
  /** Text typed into a box; the camera frames the box while it fills. */
  | {
      readonly on: 'type'
      readonly at: number
      readonly end: number
      readonly box: Box
      readonly layout?: Layout
      readonly zoom?: false
    }
  /**
   * The viewer is shown a target with nothing done to it: a hover once the pointer arrives, a
   * scroll's target once in view. The camera frames it as it frames a click.
   */
  | {
      readonly on: 'look'
      readonly at: number
      readonly end: number
      readonly box: Box
      readonly layout?: Layout
    }
  | { readonly on: 'press'; readonly at: number; readonly key: string }
  /**
   * The page scrolled or navigated: the whole view changes, so the camera stays wide. `dy` is how
   * far the content moved up, in page pixels (older takes have none).
   */
  | { readonly on: 'scroll'; readonly at: number; readonly end: number; readonly dy?: number }
  | { readonly on: 'navigate'; readonly at: number; readonly end: number }
  /** The recorder waited for the page (loading, an element to appear): dead time to cut. */
  | { readonly on: 'wait'; readonly at: number; readonly end: number }
  /** The author asked for a hold: kept as is. */
  | { readonly on: 'pause'; readonly at: number; readonly end: number }

/** A caption or chapter title, timed on the recording. */
export interface Mark {
  readonly kind: 'caption' | 'chapter'
  readonly text: string
  readonly at: number
  /** Until when it shows, when the author said (`ms`); otherwise for its reading time. */
  readonly until?: number
  /** The author asked it to stay until the next mark (`"hold": true`). */
  readonly hold?: boolean
}

/**
 * What was on screen around the current target at a moment: after each hover, scroll, click and
 * typing, and at each caption. Captions are placed so they cover none of it.
 */
export interface Glance {
  readonly at: number
  /** The current target's box, when there is one on screen. */
  readonly box?: Box
  readonly layout: Layout
}

export interface Timeline {
  /** The recording's length in ms. */
  readonly duration: number
  /** The viewport in CSS pixels, and how many frame pixels each one is. */
  readonly width: number
  readonly height: number
  readonly scale: number
  readonly events: readonly TimelineEvent[]
  readonly marks: readonly Mark[]
  /** Older takes have none; their captions keep the bottom place. */
  readonly glances?: readonly Glance[]
}
