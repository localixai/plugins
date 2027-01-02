/** What the tool takes from the globals of every host, over the helper's own: the engine has the language, and no timers or clock. */
import type { Host } from './host.ts'

export function giveGlobals(host: Host): void {
  Object.assign(globalThis, {
    setTimeout: (work: () => void, ms = 0) => host.after(ms, work),
    clearTimeout: (timer?: number) => {
      if (timer !== undefined) host.clear(timer)
    },
    performance: { now: () => host.now() },
  })
}
