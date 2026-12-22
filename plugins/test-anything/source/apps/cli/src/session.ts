/**
 * The drivers as a registry over `DriverName` (LS-TYPE-3): a browser for web addresses, and an app
 * on a twin for every system twin drives, each through its desk (`desk/session.ts`). Each may
 * also need something ready before any session starts, done where a person sees it.
 */
import type { DriverName, Target } from '@test-anything/contracts'

import { androidDesk } from './android/desk.ts'
import type { DeskMaker } from './desk/session.ts'
import { openOnTwin } from './desk/session.ts'
import type { Session, SessionOptions } from './driver.ts'
import { iosDesk } from './ios/desk.ts'
import { linuxDesk } from './linux/desk.ts'
import { macosDesk } from './macos/desk.ts'
import { ensureChromium } from './web/browser.ts'
import { openWeb } from './web/session.ts'
import { windowsDesk } from './windows/desk.ts'

interface Driver {
  open(target: Target, options: SessionOptions): Promise<Session>
  /** Before the first session: Chromium installed for the web; nothing for a twin. */
  prepare(options: SessionOptions): Promise<void>
  /** Whether a session may set its own screen size (a browser can; a twin has its display). */
  readonly resizable: boolean
}

const onTwin = (make: DeskMaker): Driver => ({
  open: (target, options) => openOnTwin(target, options, make),
  prepare: () => Promise.resolve(),
  resizable: false,
})

const DRIVERS: Record<DriverName, Driver> = {
  web: { open: openWeb, prepare: (options) => ensureChromium(options.browser), resizable: true },
  macos: onTwin(macosDesk),
  linux: onTwin(linuxDesk),
  android: onTwin(androidDesk),
  ios: onTwin(iosDesk),
  windows: onTwin(windowsDesk),
}

/** Opens a session, first making ready what the driver needs (Chromium on first use). */
export async function openSession(target: Target, options: SessionOptions): Promise<Session> {
  const driver = DRIVERS[target.driver]
  await driver.prepare(options)
  return driver.open(target, options)
}

/** Whether sessions on this target can be opened at another screen size. */
export function resizable(target: Target): boolean {
  return DRIVERS[target.driver].resizable
}
