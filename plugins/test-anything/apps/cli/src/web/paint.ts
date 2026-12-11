/**
 * Waiting until a page has really painted, for the picture that is about to be taken: fonts are
 * ready, nothing visible is still running a finite animation or transition (an intro that fades
 * in), and the frame is not one flat colour. A frame that stays flat is looked at a few more times
 * and, if it never changes, reported as blank rather than kept as an empty tile.
 */
import type { Page } from 'playwright'
import { PNG } from 'pngjs'

import { sleep } from '../sys.ts'

const ANIMATION_CAP_MS = 5000
/** How long to wait for a picture with content that holds still. */
const PAINT_CAP_MS = 4500
const LOOK_GAP_MS = 400
/** How long the picture must be the same before it counts as done. */
const STILL_MS = 1000
/** Look at every third pixel in each direction, and call the frame painted at this many differing. */
const STRIDE = 3
const PAINTED_SAMPLES = 8
/** How far a pixel's channel sum must be from the first pixel's to count as different. */
const DIFFERENT = 24

/** Runs in the page: whether fonts are ready and no visible element runs a finite animation. */
const SETTLED = `(async () => {
  await document.fonts.ready
  return document.getAnimations().every((a) => {
    if (a.playState !== 'running') return true
    const timing = a.effect && a.effect.getComputedTiming()
    if (!timing || timing.iterations === Infinity) return true
    const target = a.effect.target
    return !(target && target.getClientRects().length > 0)
  })
})()`

/** Whether an image has more than one colour worth the name, sampled. */
export function hasContent(png: PNG): boolean {
  const { width, height, data } = png
  const first = (data[0] ?? 0) + (data[1] ?? 0) + (data[2] ?? 0)
  let different = 0
  for (let y = 0; y < height; y += STRIDE)
    for (let x = 0; x < width; x += STRIDE) {
      const i = (y * width + x) * 4
      const sum = (data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0)
      if (Math.abs(sum - first) > DIFFERENT && (different += 1) >= PAINTED_SAMPLES) return true
    }
  return false
}

/**
 * Waits for fonts and animations (up to a cap), then for a picture that has content and has held
 * still for a while, on a page at least `minAgeMs` old: a screen that is still for a moment may be
 * waiting on a timer, so a young page is given time to show what it is going to show. A page with
 * an endless animation never holds still, so the wait has a cap, and the last picture with
 * content counts as painted. `tick` is told how long the wait has run, so the caller can let a
 * date that a test holds still run on meanwhile.
 */
export async function waitPainted(
  page: Page,
  minAgeMs: number,
  tick: (sinceMs: number) => Promise<void>,
): Promise<boolean> {
  const start = Date.now()
  while (Date.now() - start < ANIMATION_CAP_MS) {
    const done = await page.evaluate<boolean>(SETTLED).catch(() => true)
    if (done) break
    await sleep(150)
  }
  let previous: Buffer | undefined
  let content = false
  let stillSince = 0
  const looking = Date.now()
  while (Date.now() - looking < PAINT_CAP_MS + minAgeMs) {
    await tick(Date.now() - start)
    const frame = await page.screenshot({ type: 'png', scale: 'css' }).catch(() => undefined)
    if (frame === undefined) return true
    content = hasContent(PNG.sync.read(frame))
    if (previous?.equals(frame) !== true) stillSince = Date.now()
    previous = frame
    const age = await page.evaluate<number>('performance.now()').catch(() => minAgeMs)
    if (content && age >= minAgeMs && Date.now() - stillSince >= STILL_MS) return true
    await sleep(LOOK_GAP_MS)
  }
  return content
}
