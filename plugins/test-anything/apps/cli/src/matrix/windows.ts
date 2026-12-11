/**
 * The Windows lane: Edge (or Chrome) on a Windows machine, driven through its DevTools endpoint,
 * so the engine, the fonts and the always-visible scrollbars are the real ones. The machine, the
 * tunnel to its debugging port and the browser started with `--remote-debugging-port` are the
 * caller's (the README gives the recipe); this lane connects to the `endpoint` it is given. A
 * desktop browser has no phone screen, so only the non-mobile devices of a request run here.
 */
import { browserLane } from './browser.ts'
import type { Lane } from './lane.ts'

/** Whether something answers the DevTools protocol at `endpoint`. */
async function answers(endpoint: string): Promise<boolean> {
  try {
    const response = await fetch(new URL('/json/version', endpoint), {
      signal: AbortSignal.timeout(4000),
    })
    return response.ok
  } catch {
    return false
  }
}

const lane = browserLane('edge-windows', (job) => ({ endpoint: job.endpoint ?? '' }))

export const windowsLane: Lane = {
  async unavailable(job) {
    if (job.endpoint === undefined)
      return 'no endpoint given: start Edge on the Windows machine with --remote-debugging-port, tunnel the port here and pass endpoint (http://127.0.0.1:PORT)'
    if (!(await answers(job.endpoint)))
      return `nothing answers the DevTools protocol at ${job.endpoint}: is Edge running with --remote-debugging-port and the port tunnelled?`
    if (job.devices.every((preset) => preset.device.mobile))
      return 'a desktop browser has no phone screen: add a laptop or tablet device'
    return undefined
  },
  run: (job) => lane.run({ ...job, devices: job.devices.filter((p) => !p.device.mobile) }),
}
