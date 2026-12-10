/**
 * Where the plugin's runtime lives: Playwright at the version the CLI was built against, and its
 * Chromium, in the plugin's data folder (`PLUGIN_DATA` from an Agent Plugins client, Claude Code's
 * `CLAUDE_PLUGIN_DATA`, else `~/.cache/demo-anything`).
 * The plugin itself ships only its own code; these are fetched once, on first start.
 */
import { homedir } from 'node:os'
import { join } from 'node:path'

/** The Playwright the CLI is built and tested against (`apps/cli/package.json`; a test holds them equal). */
export const PLAYWRIGHT = '1.65.2'

/** The SHA-256 of each package's registry tarball at that version; a download that differs is refused. */
export const PACKAGES: Readonly<Record<string, string>> = {
  playwright: '260eead18a57d0cfb65a2373b0cfd36a0f1ae2bdf40edbfd18c7d3db215cfe98',
  'playwright-core': '7430e43aaff66666975cef27e2268c670d79ad35da50215e654d9cb7be53643e',
}

/** A folder from the environment, unless unset or a placeholder a client left unexpanded. */
const folder = (value: string | undefined): string | undefined =>
  value && !value.includes('${') ? value : undefined

export interface Runtime {
  /** The data folder: `package.json` and `node_modules/` for Playwright, `browsers/` for Chromium. */
  readonly data: string
  readonly modules: string
  readonly browsers: string
}

export const runtimeOf = (env: NodeJS.ProcessEnv): Runtime => {
  const data =
    folder(env['PLUGIN_DATA']) ??
    folder(env['CLAUDE_PLUGIN_DATA']) ??
    join(homedir(), '.cache', 'demo-anything')
  return {
    data,
    modules: join(data, 'node_modules'),
    browsers: env['PLAYWRIGHT_BROWSERS_PATH'] || join(data, 'browsers'),
  }
}
