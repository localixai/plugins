/**
 * What makes a web page do the same thing when recorded and when replayed: randomness from a fixed
 * seed and a clock that reads a fixed time, moved forward one step at a time. Both apply to every
 * session alike, so a recording and its replay see the same ids, order and dates.
 */
import type { BrowserContext } from 'playwright'

/** The time every session starts at, and how far each step moves it. */
const START = Date.parse('2030-01-01T09:00:00Z')
const STEP_MS = 1000

/**
 * Runs before any page script. `Math.random`, `crypto.getRandomValues` and `crypto.randomUUID`
 * draw from one seeded generator. Each page load in a tab takes the next seed (counted in session
 * storage), so ids made after a reload never repeat ones made before it.
 */
const SEEDED = `(() => {
  let load = 0
  try {
    load = Number(sessionStorage.getItem('test-anything-loads') || 0)
    sessionStorage.setItem('test-anything-loads', String(load + 1))
  } catch {}
  let seed = (0x5eed1234 + Math.imul(load, 0x9e3779b9)) | 0
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (t ^ (t >>> 14)) >>> 0
  }
  Math.random = () => next() / 4294967296
  if (!globalThis.crypto) return
  const fill = (array) => {
    const view = new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
    for (let i = 0; i < view.length; i++) view[i] = next() & 255
    return array
  }
  crypto.getRandomValues = fill
  crypto.randomUUID = () => {
    const b = fill(new Uint8Array(16))
    b[6] = (b[6] & 15) | 64
    b[8] = (b[8] & 63) | 128
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20)
  }
})()`

/** Seeds the context's pages and sets their clock to the start. */
export async function makeDeterministic(context: BrowserContext): Promise<void> {
  await context.addInitScript(SEEDED)
  await context.clock.setFixedTime(START)
}

/**
 * The clock for step `n`: timers keep running, only the date moves. `extraMs` lets the date run on
 * for a while within the step, which a page that animates by the date needs to show its screen.
 */
export async function clockAt(context: BrowserContext, n: number, extraMs = 0): Promise<void> {
  await context.clock.setFixedTime(START + n * STEP_MS + extraMs)
}
