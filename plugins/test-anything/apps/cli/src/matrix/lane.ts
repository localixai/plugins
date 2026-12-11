/**
 * The shape every matrix lane shares: a job (which screens, which devices, which colour schemes)
 * in, a picture per screen and device out. A lane is one way of seeing a page on a device: a
 * browser with a device's screen emulated, or real Safari in a simulator. Lanes live in one
 * registry (`lanes.ts`), so a new one is a new entry, never a branch in the engine.
 */
import type { ColorScheme, Detector, LaneName } from '@test-anything/contracts'
import { GEOMETRY_DETECTORS, SCREEN_DETECTORS } from '@test-anything/contracts'
import type { Preset } from '@test-anything/core'

import type { DetectorOptions } from '../driver.ts'
import type { RunFolder } from '../run-folder.ts'

/** One screen of the app: a name for the sheet, an address, and a text to wait for. */
export interface Screen {
  readonly name: string
  /** Absolute. May be a seed address that sets state and redirects (`/__seed?go=/home`). */
  readonly url: string
  readonly waitFor?: string
  /** Controls to click once the page is ready, in order, to reach a state (a button's name). */
  readonly click?: readonly { readonly name: string; readonly role?: string | undefined }[]
}

export interface Job {
  readonly base: string
  readonly screens: readonly Screen[]
  /** Recorded flows (files) whose every screen is walked on each device, too. */
  readonly flows: readonly string[]
  readonly devices: readonly Preset[]
  readonly schemes: readonly ColorScheme[]
  /** Whole page instead of the first screen. */
  readonly full: boolean
  /** Keep the clock and randomness fixed, so the flows replay exactly. */
  readonly deterministic: boolean
  /** How old a page must be before it is pictured, ms. */
  readonly settleMs: number
  readonly detectors: DetectorOptions
  readonly run: RunFolder
  /** A running Chromium-family browser to connect to, for the Windows lane. */
  readonly endpoint?: string
  /** The Android twin for the `android` lane; the first one when absent. */
  readonly twin?: string
}

/** One picture of one screen on one device, and what the detectors found there for the first time. */
export interface Shot {
  readonly screen: string
  readonly device: string
  readonly scheme: string
  readonly size: string
  readonly lane: LaneName
  /** Relative to the run folder. */
  readonly file: string
  readonly findings: number
}

export interface Lane {
  /** Why this lane cannot run here and now, or undefined when it can. */
  unavailable(job: Pick<Job, 'endpoint' | 'devices' | 'twin'>): Promise<string | undefined>
  run(job: Job): Promise<Shot[]>
}

/**
 * What a matrix looks for by default: the screen's own geometry, plus the console and the network,
 * which break on one device and not on another. The caller's `detectors` replace this.
 */
export const MATRIX_DETECTORS: readonly Detector[] = [
  'overflow',
  'console-error',
  'failed-request',
  ...GEOMETRY_DETECTORS,
  ...SCREEN_DETECTORS,
]
