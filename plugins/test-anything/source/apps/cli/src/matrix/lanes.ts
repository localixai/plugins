/**
 * The matrix's lanes as a registry over `LaneName` (LS-TYPE-3): Chromium with a device's screen
 * emulated, real Safari in an iOS Simulator, Edge on a Windows machine, Chrome on an Android twin.
 */
import type { LaneName } from '@test-anything/contracts'

import { androidLane } from './android.ts'
import { browserLane } from './browser.ts'
import type { Lane } from './lane.ts'
import { simulatorLane } from './simulator.ts'
import { windowsLane } from './windows.ts'

export const LANE_TABLE: Record<LaneName, Lane> = {
  chrome: browserLane('chrome', () => ({})),
  'safari-ios': simulatorLane,
  'edge-windows': windowsLane,
  android: androidLane,
}
