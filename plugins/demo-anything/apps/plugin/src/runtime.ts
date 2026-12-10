/**
 * Where the plugin's runtime lives: Playwright at the version the CLI was built against, and its
 * Chromium, in the plugin's data folder (`CLAUDE_PLUGIN_DATA`, else `~/.cache/demo-anything`).
 * The plugin itself ships only its own code; these are fetched once, on first start.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'

/** The Playwright the CLI is built and tested against (`apps/cli/package.json`; a test holds them equal). */
export const PLAYWRIGHT = '1.65.2'

export interface Runtime {
  /** The data folder: `package.json` and `node_modules/` for Playwright, `browsers/` for Chromium. */
  readonly data: string
  readonly modules: string
  readonly browsers: string
}

export const runtimeOf = (env: NodeJS.ProcessEnv): Runtime => {
  const data = env['CLAUDE_PLUGIN_DATA'] || join(homedir(), '.cache', 'demo-anything')
  return {
    data,
    modules: join(data, 'node_modules'),
    browsers: env['PLAYWRIGHT_BROWSERS_PATH'] || join(data, 'browsers'),
  }
}
