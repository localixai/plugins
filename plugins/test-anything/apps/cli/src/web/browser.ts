/**
 * Chromium for the web driver, installed on first use: Playwright keeps its browsers in its own
 * cache and a fresh install has none, so the first session downloads one and says so on stderr.
 */
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

import { chromium } from 'playwright'
import type { Browser } from 'playwright'

import type { BrowserChoice } from '../driver.ts'
import { runShown } from '../sys.ts'

/** How Playwright says its browser is not there. */
const MISSING = /Executable doesn't exist|playwright install/i

async function install(): Promise<void> {
  const into = process.env['PLAYWRIGHT_BROWSERS_PATH'] ?? "Playwright's cache"
  process.stderr.write(
    `test-anything: Chromium is not installed yet; downloading it once into ${into} (about 300 MB)…\n`,
  )
  const cli = join(dirname(createRequire(import.meta.url).resolve('playwright')), 'cli.js')
  const code = await runShown([process.execPath, cli, 'install', 'chromium'])
  if (code !== 0)
    throw new Error(
      'could not install Chromium: run `npx playwright install chromium` and try again',
    )
  process.stderr.write('test-anything: Chromium is installed.\n')
}

export async function launchChromium(choice: BrowserChoice = {}): Promise<Browser> {
  if (choice.endpoint !== undefined) return chromium.connectOverCDP(choice.endpoint)
  if (choice.channel !== undefined) return chromium.launch({ channel: choice.channel })
  try {
    return await chromium.launch()
  } catch (error) {
    if (!(error instanceof Error) || !MISSING.test(error.message)) throw error
  }
  await install()
  return chromium.launch()
}

let installed: Promise<void> | undefined

/** Before the first session: a missing Chromium is installed, once per server. */
export function ensureChromium(choice: BrowserChoice = {}): Promise<void> {
  // An installed browser or one already running needs nothing downloaded.
  if (choice.channel !== undefined || choice.endpoint !== undefined) return Promise.resolve()
  installed ??= launchChromium().then((browser) => browser.close())
  installed.catch(() => {
    installed = undefined
  })
  return installed
}
