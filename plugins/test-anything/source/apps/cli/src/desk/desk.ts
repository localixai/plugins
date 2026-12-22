/**
 * What an app session needs from the system it runs on, one per system: read the app's
 * accessibility tree as text with refs, count and act on the elements a locator names, and start
 * the app. The session above it (`session.ts`) is the same on every system: it turns refs into
 * locators, records steps and checkpoints, looks for unnamed controls and takes the screen and
 * the video from twin.
 */
import type { Locator, Target } from '@test-anything/contracts'

/** The tree as text (`- role "name" [ref=eN]: value`) and each short ref with the desk's handle. */
export interface Tree {
  readonly tree: string
  readonly refs: Map<string, string>
}

/**
 * The actions a desk performs through the app's tree (and `press` and `back` as the system has
 * them); `open` and `expect` are the session's, the screen's four (`tap`, `swipe`, `type`, `run`)
 * work the same on every twin.
 */
export type DeskAction = 'click' | 'fill' | 'select' | 'check' | 'press' | 'back'

/** Reading and acting through the app's accessibility tree, where the system gives one. */
export interface TreeAccess {
  snapshot(app: string): Promise<Tree>
  /** How many elements the locator matches now. */
  count(app: string, locator: Locator): Promise<number>
  act(app: string, action: DeskAction, locator: Locator | undefined, value?: string): Promise<void>
}

export interface Desk {
  /** Starts the app (or brings it forward) and runs `prepare` once it is up. */
  launch(app: string, prepare: string | undefined): Promise<void>
  /** The tree, or absent where the system gives none: the tester then works by the screen. */
  readonly tree?: TreeAccess
  /** What the tester should know when there is no tree: why, and how to get one. */
  readonly note?: string
  /** Types text into what has focus, where the system has a surer way than twin's keyboard. */
  typeText?(text: string): Promise<void>
  /** A command on the machine, its output; a `StepError` with what it said when it fails. */
  run(command: string): Promise<string>
  /**
   * What the system reports on its own since the last call, each problem once: a crash, a fatal
   * log line, an app that stopped answering. Absent where the system has no such record.
   */
  problems?(app: string): Promise<string[]>
  /** Puts back anything the desk changed on the machine (forwarded ports, a helper it started). */
  close?(): Promise<void>
}

/** Where a desk works: the twin's name and the target it was opened for. */
export interface Where {
  readonly twin: string
  readonly target: Target
}
