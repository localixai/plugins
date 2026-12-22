/**
 * The Android lane: Chrome on an Android device of the lab's twin. The twin is started through
 * `twin up` (never by calling the emulator), Chrome's DevTools socket is forwarded with
 * `adb forward`, and the same browser lane as on a desktop drives it: the device's real viewport,
 * density, touch and colour scheme, the geometry detectors and the paint wait. A foldable or a
 * tablet is the same device set to that size and density with `wm size` and `wm density` for the
 * run and put back after. The twin is left as it was found. Desktop devices do not run here.
 */
import { screenOf } from '@test-anything/core'

import { AndroidHost, androidTwins, findTools } from './android-host.ts'
import { browserLane } from './browser.ts'
import type { Job, Lane, Shot } from './lane.ts'

/** The localhost ports of the app, which the device reaches through `adb reverse`. */
function localPorts(job: Job): string[] {
  const urls = [job.base, ...job.screens.map((screen) => screen.url)]
  const ports = new Set<string>()
  for (const raw of urls) {
    const url = new URL(raw)
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
      ports.add(url.port === '' ? (url.protocol === 'https:' ? '443' : '80') : url.port)
  }
  return [...ports]
}

export const androidLane: Lane = {
  async unavailable(job) {
    const tools = findTools()
    if (tools.twin === undefined)
      return 'twin is not installed (localix-twin): the Android lane starts a device through it'
    if (tools.adb === undefined)
      return 'no Android SDK: adb was not found on the PATH, in $ANDROID_HOME or in ~/Library/Android/sdk'
    const twins = await androidTwins(tools.twin)
    const wanted = job.twin === undefined ? twins[0] : twins.find((item) => item.name === job.twin)
    if (wanted === undefined)
      return job.twin === undefined
        ? 'no Android twin: make one with `twin create phone --os android`'
        : `no Android twin named ${job.twin} (${twins.map((item) => item.name).join(', ') || 'none'})`
    if (job.devices.every((preset) => !preset.device.mobile))
      return 'a phone has no desktop screen: add a phone, a foldable or a tablet'
    return undefined
  },
  async run(job) {
    const tools = findTools()
    if (tools.twin === undefined || tools.adb === undefined) return []
    const twins = await androidTwins(tools.twin)
    const twin = job.twin === undefined ? twins[0] : twins.find((item) => item.name === job.twin)
    if (twin === undefined) return []
    const host = await AndroidHost.open({ twin: tools.twin, adb: tools.adb }, twin)
    const shots: Shot[] = []
    try {
      const endpoint = await host.chrome()
      for (const port of localPorts(job)) await host.reach(port)
      const lane = browserLane('android', () => ({ endpoint, shared: true }))
      for (const preset of job.devices.filter((item) => item.device.mobile)) {
        await host.screen(screenOf(preset))
        shots.push(...(await lane.run({ ...job, devices: [preset] })))
      }
    } finally {
      await host.release()
    }
    return shots
  },
}
