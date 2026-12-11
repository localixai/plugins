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

/**
 * What a step does. The first eight act on an element by its locator (or, `press`, on whatever has
 * the focus); the screen's own four work on any system, with or without a tree: `tap` and `swipe`
 * at screen pixels (`x,y`, `x1,y1,x2,y2`), `type` into what has the focus, and `run`, a command on
 * the machine (installing the app, resetting its data, reading a log).
 */
export const ACTIONS = [
  'open',
  'click',
  'fill',
  'press',
  'select',
  'check',
  'back',
  'expect',
  'tap',
  'swipe',
  'type',
  'run',
] as const
export type Action = (typeof ACTIONS)[number]

/**
 * Where an app runs: a web address in a browser, or an app on a machine twin drives: a macOS or
 * Linux twin, an Android or iPhone twin, or a Windows machine attached to twin by its screen.
 */
export const DRIVERS = ['web', 'macos', 'linux', 'android', 'ios', 'windows'] as const
export type DriverName = (typeof DRIVERS)[number]

/** The systems a twin app runs on: every driver but the browser. */
export const SYSTEMS = ['macos', 'linux', 'android', 'ios', 'windows'] as const
export type SystemName = (typeof SYSTEMS)[number]

/** What a browser tells the app about the person's colour scheme (`prefers-color-scheme`). */
export const COLOR_SCHEMES = ['dark', 'light', 'no-preference'] as const
export type ColorScheme = (typeof COLOR_SCHEMES)[number]

export const SEVERITIES = ['critical', 'major', 'minor', 'cosmetic'] as const
export type Severity = (typeof SEVERITIES)[number]

/** What the driver finds on its own, with no model and no judgment: the ones on by default. */
export const DETECTORS = [
  'console-error',
  'failed-request',
  'broken-link',
  'overflow',
  'unnamed-control',
  'missing-alt',
  'stuck-loading',
] as const

/**
 * The geometry detectors: what a layout gets wrong on one screen size and not on another (text
 * cut off, a target too small for a finger, content hidden under a fixed bar or a safe area). They
 * are off until asked for, since a desktop pass has no use for them; the device matrix turns them on.
 */
export const GEOMETRY_DETECTORS = [
  'clipped-text',
  'small-target',
  'under-fixed-bar',
  'safe-area',
] as const

/**
 * The screen that never paints: after the page has loaded and its animations ended, the picture
 * is one flat colour. Off by default like the geometry ones; the device matrix turns it on so a
 * tile is never silently empty.
 */
export const SCREEN_DETECTORS = ['blank-screen'] as const

/** Every detector there is, the default seven, the geometry four and the blank screen. */
export const ALL_DETECTORS = [...DETECTORS, ...GEOMETRY_DETECTORS, ...SCREEN_DETECTORS] as const
export type Detector = (typeof ALL_DETECTORS)[number]

/**
 * Where a device matrix can run: Chromium with a device's screen emulated, real Safari in an iOS
 * Simulator, Edge on a Windows machine, or Chrome on an Android device in the lab's twin. Each is a lane of
 * the matrix.
 */
export const LANES = ['chrome', 'safari-ios', 'edge-windows', 'android'] as const
export type LaneName = (typeof LANES)[number]

/** A finding's kind: reported by a persona, or one of the detectors. */
export const KINDS = ['reported', ...ALL_DETECTORS] as const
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
  'clipped-text': 'detected',
  'small-target': 'detected',
  'under-fixed-bar': 'detected',
  'safe-area': 'detected',
  'blank-screen': 'detected',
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

/**
 * A device a browser pretends to be: its screen, pixel density, touch and the system bars that
 * cut into the screen (the notch and the home indicator), as CSS pixels. A flow keeps it, so a
 * replay sees the same screen.
 */
export interface Device {
  readonly name: string
  readonly scale: number
  readonly mobile: boolean
  readonly touch: boolean
  /** Safe-area insets (`env(safe-area-inset-*)`) the device reports, in CSS pixels. */
  readonly insets: { readonly top: number; readonly bottom: number }
}

/** Where a flow runs: a web address in a browser, or an app on a twin. */
export interface Target {
  readonly driver: DriverName
  /**
   * The web address, or the app on the twin: its name on macOS, its command or desktop name on
   * Linux, its package on Android, its bundle id on iPhone, its program or app id on Windows.
   */
  readonly address: string
  readonly twin?: string
  /**
   * Windows only: the command that runs PowerShell on the machine (twin runs no agent there), such
   * as `ssh -p 2222 me@127.0.0.1`; the script to run is its last argument.
   */
  readonly shell?: string
  /** A shell command run in the twin once the app is open, so every session starts the same. */
  readonly prepare?: string
  /** Run each session in a throwaway clone of the twin, so no state is left from the last one. */
  readonly fresh?: boolean
  readonly viewport: { readonly width: number; readonly height: number }
  /** The colour scheme a browser asks the app for; the app's own default when absent. */
  readonly colorScheme?: ColorScheme
  /** The device a browser emulates, when the screen size alone is not the whole story. */
  readonly device?: Device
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
