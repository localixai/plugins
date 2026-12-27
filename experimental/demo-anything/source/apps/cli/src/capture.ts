/**
 * The camera behind the film: Chromium's screencast, one JPEG for every frame the page paints
 * (up to 60 a second, none while nothing changes), each with the time it was painted. The
 * frames and their times become an ffconcat list that plays them back at their real pace.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { CDPSession, Page } from 'playwright'
import { write } from './sys.ts'

export interface Shot {
  readonly file: string
  /** Wall-clock ms when the frame was painted. */
  readonly at: number
}

export interface Capture {
  /** Wall-clock ms of the first frame: time 0 of the timeline. */
  readonly origin: number
  stop(): Promise<readonly Shot[]>
}

/** Now, in wall-clock ms with sub-ms precision: the screencast's clock. */
export const now = (): number => performance.timeOrigin + performance.now()

export const startCapture = async (page: Page, dir: string, quality = 92): Promise<Capture> => {
  mkdirSync(dir, { recursive: true })
  const cdp: CDPSession = await page.context().newCDPSession(page)
  const shots: Shot[] = []
  const writes: Promise<void>[] = []
  let resolve: ((at: number) => void) | undefined
  const first = new Promise<number>((done) => (resolve = done))
  cdp.on('Page.screencastFrame', (frame) => {
    void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId })
    const at = (frame.metadata.timestamp ?? now() / 1000) * 1000
    const file = join(dir, `f${String(shots.length).padStart(6, '0')}.jpg`)
    shots.push({ file, at })
    writes.push(write(file, Buffer.from(frame.data, 'base64')))
    resolve?.(at)
  })
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality,
    maxWidth: 8000,
    maxHeight: 8000,
  })
  // A still page paints nothing: nudge one paint so the first frame comes now.
  await page.evaluate(() => {
    document.documentElement.style.outline = '0px solid transparent'
  })
  const origin = await first
  return {
    origin,
    async stop() {
      await cdp.send('Page.stopScreencast')
      await Promise.all(writes)
      await cdp.detach()
      return shots
    },
  }
}

/** The frames as an ffconcat list, each shown until the next, the last until `end` (wall ms). */
export const concatList = (shots: readonly Shot[], origin: number, end: number): string => {
  const kept = shots.filter((shot) => shot.at >= origin - 1)
  const lines = ['ffconcat version 1.0']
  kept.forEach((shot, i) => {
    const next = kept[i + 1]?.at ?? end
    lines.push(`file '${shot.file}'`, `duration ${(Math.max(next - shot.at, 1) / 1000).toFixed(6)}`)
  })
  const last = kept.at(-1)
  if (last) lines.push(`file '${last.file}'`)
  return `${lines.join('\n')}\n`
}
