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

test("an Agent Plugins client's PLUGIN_DATA comes first; a placeholder left unexpanded is no folder", () => {
  expect(runtimeOf({ PLUGIN_DATA: '/a', CLAUDE_PLUGIN_DATA: '/c' }).data).toBe('/a')
  expect(runtimeOf({ PLUGIN_DATA: '${PLUGIN_DATA}', CLAUDE_PLUGIN_DATA: '/c' }).data).toBe('/c')
})
