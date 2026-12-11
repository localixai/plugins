/**
 * The shapes every workspace agrees on: a flow (the steps a tester walked, each with a stable
 * locator and the checkpoint seen after it), a bug with its evidence, and a persona run's summary.
 * Closed sets are one `as const` array and its union (LS-TYPE-4); input from files is parsed by
 * `parseFlow` at the adapter (LS-TS-3).
 */

/** A value, or why there is none. */
export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E }

export const ACTIONS = [
  'open',
  'click',
  'fill',
  'press',
  'select',
  'check',
  'back',
  'expect',
] as const
export type Action = (typeof ACTIONS)[number]

export const DRIVERS = ['web', 'macos'] as const
export type DriverName = (typeof DRIVERS)[number]

/** What a browser tells the app about the person's colour scheme (`prefers-color-scheme`). */
export const COLOR_SCHEMES = ['dark', 'light', 'no-preference'] as const
export type ColorScheme = (typeof COLOR_SCHEMES)[number]

export const SEVERITIES = ['critical', 'major', 'minor', 'cosmetic'] as const
export type Severity = (typeof SEVERITIES)[number]

/** What the driver finds on its own, with no model and no judgment. */
export const DETECTORS = [
  'console-error',
  'failed-request',
  'broken-link',
  'overflow',
  'unnamed-control',
  'missing-alt',
  'stuck-loading',
] as const
export type Detector = (typeof DETECTORS)[number]

/** A finding's kind: reported by a persona, or one of the detectors. */
export const KINDS = ['reported', ...DETECTORS] as const
export type Kind = (typeof KINDS)[number]

export const SOURCES = ['persona', 'detected'] as const
export type Source = (typeof SOURCES)[number]

/** Who found a finding of each kind. */
export const SOURCE_OF: Readonly<Record<Kind, Source>> = {
  reported: 'persona',
  'console-error': 'detected',
  'failed-request': 'detected',
  'broken-link': 'detected',
  overflow: 'detected',
  'unnamed-control': 'detected',
  'missing-alt': 'detected',
  'stuck-loading': 'detected',
}

/** An element by what a person and a screen reader call it: a role and an accessible name. */
export interface Locator {
  readonly role: string
  readonly name?: string
  /** A uniquely named container, when the role and name alone match more than one element. */
  readonly within?: { readonly role: string; readonly name: string }
  /** The position among equal matches: the last resort, and the mark of a weak locator. */
  readonly nth?: number
}

/** What the tester saw after a step: the accessibility tree as text, the address, the errors. */
export interface Checkpoint {
  readonly url: string
  readonly aria: string
  readonly console: readonly string[]
  /** A baseline image beside the flow, compared pixel by pixel when present. */
  readonly screenshot?: string
}

export interface Step {
  readonly action: Action
  readonly locator?: Locator
  readonly value?: string
  readonly checkpoint: Checkpoint
}

/** Where a flow runs: a web address in a browser, or an app in a macOS twin. */
export interface Target {
  readonly driver: DriverName
  /** The web address, or the app's name in the twin. */
  readonly address: string
  readonly twin?: string
  /** A shell command run in the twin once the app is open, so every session starts the same. */
  readonly prepare?: string
  /** Run each session in a throwaway clone of the twin, so no state is left from the last one. */
  readonly fresh?: boolean
  readonly viewport: { readonly width: number; readonly height: number }
  /** The colour scheme a browser asks the app for; the app's own default when absent. */
  readonly colorScheme?: ColorScheme
}

export interface Flow {
  readonly format: 'test-anything/flow@1'
  readonly name: string
  readonly persona: string
  readonly target: Target
  readonly steps: readonly Step[]
}

export interface Evidence {
  /** Full-size screenshot file, relative to the run folder. */
  readonly screenshot?: string
  /** A short video ending at the bug, relative to the run folder. */
  readonly clip?: string
  readonly console: readonly string[]
  readonly network: readonly string[]
  /** How many steps of the flow came before the bug, and when it was reported. */
  readonly atStep: number
  readonly atMs: number
}

/** Where a finding was seen: the page's address, and the element when there is one. */
export interface Place {
  readonly page: string
  readonly locator?: Locator
}

export interface Bug {
  readonly id: string
  readonly persona: string
  readonly kind: Kind
  readonly place: Place
  /** For a detected finding, what makes it this one (a message, an address, an element). */
  readonly subject?: string
  readonly title: string
  readonly severity: Severity
  readonly expected: string
  readonly actual: string
  readonly reproduce: readonly string[]
  readonly evidence: Evidence
}

/**
 * One session of a run: the role the tester played (a preset's id, its own label, or a pass with
 * no model such as the phone pass), how long it took and what it found.
 */
export interface PersonaRun {
  readonly persona: string
  readonly durationMs: number
  readonly finished: boolean
  readonly summary: string
  readonly bugs: readonly Bug[]
  /** The recorded flow, relative to the run folder. */
  readonly flow?: string
  readonly video?: string
}
