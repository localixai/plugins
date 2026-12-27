/**
 * A scenario: the film's script, as `demo.json` holds it after parsing. Each step is one action
 * the recorder plays with a human feel; captions and chapters are edit marks, not actions.
 */

/** Every step a scenario may hold, one closed set (LS-TYPE-4). */
export const STEP_NAMES = [
  'goto',
  'click',
  'hover',
  'type',
  'press',
  'scroll',
  'waitFor',
  'pause',
  'caption',
  'chapter',
  'run',
] as const
export type StepName = (typeof STEP_NAMES)[number]

/** How an element is found: by its accessible role and name first, a selector last. */
export const TARGET_KEYS = ['role', 'label', 'placeholder', 'text', 'testId', 'selector'] as const

/** A target found by one text: its label, placeholder, visible text, test id or a selector. */
type Named<K extends Exclude<(typeof TARGET_KEYS)[number], 'role'>> = {
  readonly by: K
  readonly value: string
  readonly nth?: number
}

export type Target =
  | { readonly by: 'role'; readonly role: string; readonly name?: string; readonly nth?: number }
  | Named<'label'>
  | Named<'placeholder'>
  | Named<'text'>
  | Named<'testId'>
  | Named<'selector'>
  | { readonly by: 'point'; readonly x: number; readonly y: number }

export type Step =
  | { readonly step: 'goto'; readonly url: string }
  /** `zoom: false` on click, hover, type and scroll keeps the camera where it is for that step. */
  | { readonly step: 'click'; readonly target: Target; readonly zoom?: false }
  | { readonly step: 'hover'; readonly target: Target; readonly zoom?: false }
  | {
      readonly step: 'type'
      readonly text: string
      readonly into?: Target
      readonly cps?: number
      readonly enter: boolean
      readonly zoom?: false
    }
  | { readonly step: 'press'; readonly key: string }
  | {
      readonly step: 'scroll'
      readonly by?: number
      readonly to?: Target
      readonly zoom?: false
    }
  | { readonly step: 'waitFor'; readonly target: Target; readonly timeout: number }
  | { readonly step: 'pause'; readonly ms: number }
  | {
      readonly step: 'caption'
      readonly text: string
      readonly ms?: number
      readonly hold?: boolean
    }
  | { readonly step: 'chapter'; readonly text: string }
  | { readonly step: 'run'; readonly command: string }

export interface Viewport {
  readonly width: number
  readonly height: number
  readonly scale: number
}

export const ASPECTS = ['source', '16:9', '9:16', '1:1'] as const
export type Aspect = (typeof ASPECTS)[number]

export interface Output {
  /** The film's frame: the recording's own shape, or one fitted into it with a dark ground. */
  readonly aspect: Aspect
  /** The film's height in pixels for 16:9 and source, its width for 9:16 and 1:1. */
  readonly size: number
  readonly fps: number
  /** How close the camera comes at most: 1 never zooms. */
  readonly zoom: number
  /** The GIF's width in pixels, and its ceiling in bytes. */
  readonly gifWidth: number
  readonly gifMaxBytes: number
}

export interface Scenario {
  /** Where to film: an `http(s)://` or `file://` address, or `twin:<name>` for a twin's screen. */
  readonly url: string
  readonly title?: string
  readonly viewport: Viewport
  /** `dark` asks the page for its dark theme (`prefers-color-scheme`). */
  readonly theme: 'dark' | 'light'
  readonly output: Output
  /** Steps played before filming starts: signing in, seeding data. Not in the film. */
  readonly setup: readonly Step[]
  readonly steps: readonly Step[]
}
