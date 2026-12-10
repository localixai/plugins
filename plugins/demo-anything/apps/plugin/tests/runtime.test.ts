/**
 * The runtime the launcher fetches is the one the CLI is built against, and its data folder is
 * the plugin's own, or a cache folder outside a plugin session.
 */
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { PLAYWRIGHT, runtimeOf } from '../src/runtime.ts'

test("the launcher fetches the CLI's own Playwright", () => {
  const manifest = join(import.meta.dir, '..', '..', 'cli', 'package.json')
  const cli = JSON.parse(readFileSync(manifest, 'utf8')) as { dependencies: { playwright: string } }
  expect(PLAYWRIGHT).toBe(cli.dependencies.playwright)
})

test("the data folder is the plugin's, else a cache folder", () => {
  expect(runtimeOf({ CLAUDE_PLUGIN_DATA: '/d' })).toEqual({
    data: '/d',
    modules: join('/d', 'node_modules'),
    browsers: join('/d', 'browsers'),
  })
  expect(runtimeOf({}).data.endsWith(join('.cache', 'demo-anything'))).toBe(true)
})
