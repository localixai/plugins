/**
 * The one interface every target is driven through, by a persona over MCP and by `replay` with no
 * model: observe the screen as a tree with refs, act on a ref (recorded as a stable locator), or
 * perform a recorded step.
 */
import type { Action, Checkpoint, Detector, Place, Step } from '@test-anything/contracts'
import type { Detection } from '@test-anything/core'

export interface Observation {
  /** The tree as text, each actionable element with `[ref=…]`. */
  readonly tree: string
  readonly url: string
  /** What a tester reads from the developer tools: new errors, failed requests, overflow. */
  readonly facts: readonly string[]
}

export interface ActRequest {
  readonly action: Action
  readonly ref?: string
  readonly value?: string
}

/**
 * Which Chromium-family browser a web session uses: Playwright's own by default, an installed one
 * by `channel` (`chrome`, `msedge`), or one already running that speaks the DevTools protocol
 * (Edge on a Windows machine, reached through a tunnel) by `endpoint`.
 */
export interface BrowserChoice {
  readonly channel?: 'chrome' | 'msedge'
  readonly endpoint?: string
  /**
   * Use the running browser's own window and screen as they are (Chrome on an Android device):
   * its default context, a new tab per session closed at the end, nothing emulated beyond the
   * colour scheme, since the device's viewport, density and safe areas are the real ones.
   */
  readonly shared?: boolean
}

export interface SessionOptions {
  readonly browser?: BrowserChoice
  /**
   * Fix the clock and every random source, so a recording and its replay see the same page (true
   * when absent). A page whose behaviour depends on time (an intro that animates by the date, an
   * install banner after a delay) shows nothing of it under a still clock; a visual pass sets false.
   */
  readonly deterministic?: boolean
  /** A folder for the session's video; no video when absent. */
  readonly videoDir?: string
  /** A folder for the detectors' screenshots; none when absent. */
  readonly evidenceDir?: string
  readonly detectors?: DetectorOptions
}

/**
 * Which detectors look and how patient they are. Our defaults: every detector, and a loading
 * indicator is stuck after 10 s; an agent or a person who knows the app better sets their own.
 */
export interface DetectorOptions {
  readonly only?: readonly Detector[]
  readonly stuckMs?: number
  /** Smallest side of a touch target for `small-target`; 44 px when absent. */
  readonly minTarget?: number
}

/** A detector's finding, when it was first seen and what the screen showed then. */
export interface Found {
  readonly detection: Detection
  readonly atStep: number
  readonly atMs: number
  readonly screenshot?: string
}

/** Raised for a step that cannot be done; its message is what the tester or the replay reads. */
export class StepError extends Error {}

export interface Session {
  observe(): Promise<Observation>
  /** Does what a tester asked and returns the step as it will replay. */
  act(request: ActRequest): Promise<Step>
  /** Does a recorded step by its locator. */
  perform(step: Step): Promise<void>
  /** What the screen shows now, once it stops changing. */
  checkpoint(): Promise<Checkpoint>
  /** Whether `text` is shown within the time (on a twin: once the screen settles). */
  waitFor(text: string, timeoutMs: number): Promise<boolean>
  /** Retries until the screen matches the expected checkpoint or the time runs out. */
  matches(expected: Checkpoint, timeoutMs: number): Promise<{ ok: boolean; message: string }>
  /**
   * Waits until the screen has really painted (fonts, animations, a frame that is not one flat
   * colour, held still, on a page at least `minAgeMs` old), before a picture is taken; a screen
   * that stays blank is a finding of its own.
   */
  painted(minAgeMs?: number): Promise<void>
  screenshot(file: string, full: boolean): Promise<void>
  /** Where a tester is now, and the element a ref points at, as a report places a bug. */
  place(ref?: string): Promise<Place>
  /** What the detectors found so far, each once. */
  detected(): readonly Found[]
  /** Every console error and failed request since the session opened. */
  evidence(): { console: string[]; network: string[] }
  elapsedMs(): number
  /** Closes the target; returns the video file when one was recorded. */
  close(): Promise<string | undefined>
}
