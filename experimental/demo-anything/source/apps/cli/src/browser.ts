/**
 * The browser a film is shot in. Chromium's own device scale is forced to the scenario's, so
 * the screencast delivers frames at full pixel density (2560x1440 for a 1280x720 view at 2x);
 * emulating the scale alone gives frames at CSS size, soft when the camera zooms.
 */
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

import type { Browser, BrowserContext, Page } from 'playwright'
import { chromium } from 'playwright'

import type { Scenario } from '@demo/contracts'

import { spawnShown } from './sys.ts'

export interface Stage {
  readonly browser: Browser
  readonly context: BrowserContext
  readonly page: Page
}

const MISSING = "Executable doesn't exist"

/** Fetches the headless Chromium this Playwright build expects, with its own progress shown. */
const fetchChromium = async (): Promise<void> => {
  process.stderr.write(
    'demo-anything: Chromium for Playwright is not installed here; fetching it once (about 100 MB)...\n',
  )
  const manifest = createRequire(import.meta.url).resolve('playwright/package.json')
  const cli = join(dirname(manifest), 'cli.js')
  const code = await spawnShown(process.execPath, [cli, 'install', '--only-shell', 'chromium'])
  if (code !== 0) {
    throw new Error(
      `fetching Chromium failed (exit ${code}); run \`npx playwright install chromium\` and retry`,
    )
  }
}

/** Chromium, fetched on the first run on a machine that does not have it yet. */
export const launch = async (args: readonly string[] = []): Promise<Browser> => {
  try {
    return await chromium.launch({ args: [...args] })
  } catch (error) {
    if (!String(error).includes(MISSING)) throw error
    await fetchChromium()
    return chromium.launch({ args: [...args] })
  }
}

export const openStage = async (scenario: Pick<Scenario, 'viewport' | 'theme'>): Promise<Stage> => {
  const { width, height, scale } = scenario.viewport
  const browser = await launch([`--force-device-scale-factor=${scale}`, '--hide-scrollbars'])
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    colorScheme: scenario.theme,
    reducedMotion: 'no-preference',
  })
  const page = await context.newPage()
  return { browser, context, page }
}

export const closeStage = async (stage: Stage): Promise<void> => {
  await stage.context.close()
  await stage.browser.close()
}

/** A page's address resolved against the scenario's, so steps may say `/settings`. */
export const resolveUrl = (url: string, base: string): string => new URL(url, base).toString()
