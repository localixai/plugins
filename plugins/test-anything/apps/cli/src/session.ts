/**
 * The drivers as a registry over `DriverName` (LS-TYPE-3): a browser for web addresses, a macOS
 * twin for desktop apps. Both implement `Session` (`driver.ts`); each may also need something
 * ready before any session starts, done where a person sees it.
 */
import type { DriverName, Target } from '@test-anything/contracts'

import type { Session, SessionOptions } from './driver.ts'
import { openMacos } from './macos/session.ts'
import { ensureChromium } from './web/browser.ts'
import { openWeb } from './web/session.ts'

interface Driver {
  open(target: Target, options: SessionOptions): Promise<Session>
  /** Before the first session: Chromium installed for the web; nothing for a twin. */
  prepare(): Promise<void>
  /** Whether a session may set its own screen size (a browser can; a twin has its display). */
  readonly resizable: boolean
}

const DRIVERS: Record<DriverName, Driver> = {
  web: { open: openWeb, prepare: ensureChromium, resizable: true },
  macos: { open: openMacos, prepare: () => Promise.resolve(), resizable: false },
}

export function openSession(target: Target, options: SessionOptions): Promise<Session> {
  return DRIVERS[target.driver].open(target, options)
}

export function prepareDriver(target: Target): Promise<void> {
  return DRIVERS[target.driver].prepare()
}

/** Whether sessions on this target can be opened at another screen size. */
export function resizable(target: Target): boolean {
  return DRIVERS[target.driver].resizable
}
