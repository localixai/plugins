/**
 * Writes the contact sheet: the page (`renderSheet` in the core) beside the run's pictures, and
 * the same page drawn to one PNG by the browser that is already a dependency, so a sheet needs no
 * image library. A Chromium picture cannot be taller than 16384 px; a taller sheet is cut there
 * and says so, and the page itself is always whole.
 */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import type { Sheet } from '@test-anything/core'
import { renderSheet } from '@test-anything/core'

import { launchChromium } from '../web/browser.ts'
import { writeText } from '../sys.ts'

const WIDTH = 2400
const MAX_HEIGHT = 16_000

export interface SheetFiles {
  readonly html: string
  readonly png: string
  /** Whether the picture stops short of the page. */
  readonly cut: boolean
}

export async function writeSheet(dir: string, sheet: Sheet): Promise<SheetFiles> {
  const html = join(dir, 'contact-sheet.html')
  const png = join(dir, 'contact-sheet.png')
  await writeText(html, renderSheet(sheet))
  const browser = await launchChromium()
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: 200 } })
    await page.goto(pathToFileURL(html).href, { waitUntil: 'load' })
    const height = await page.evaluate<number>('document.documentElement.scrollHeight')
    const cut = height > MAX_HEIGHT
    await page.screenshot({
      path: png,
      ...(cut ? { clip: { x: 0, y: 0, width: WIDTH, height: MAX_HEIGHT } } : { fullPage: true }),
    })
    return { html, png, cut }
  } finally {
    await browser.close()
  }
}
