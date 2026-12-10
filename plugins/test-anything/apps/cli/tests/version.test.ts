/**
 * One version everywhere a person or a host reads it: the command, the workspace and the plugin's
 * manifest (the hub's `scripts/release.mjs` moves the last two together).
 */
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { VERSION } from '../src/version.ts'

const root = join(import.meta.dir, '..', '..', '..')
const versionOf = (file: string): unknown =>
  (JSON.parse(readFileSync(join(root, file), 'utf8')) as { version?: unknown }).version

test('the command, the package and the plugin carry one version', () => {
  for (const file of ['package.json', '.claude-plugin/plugin.json'])
    expect(versionOf(file)).toBe(VERSION)
})
