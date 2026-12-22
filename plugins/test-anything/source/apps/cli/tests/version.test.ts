/**
 * One version everywhere a person or a host reads it: the command, and the plugin's manifest in both
 * its forms, Claude Code's and Agent Plugins' (the hub's `scripts/release.mjs` moves the two together).
 */
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { VERSION } from '../src/version.ts'

const root = join(import.meta.dir, '..', '..', '..', '..')
const versionOf = (file: string): unknown =>
  (JSON.parse(readFileSync(join(root, file), 'utf8')) as { version?: unknown }).version

test('the command and both manifests carry one version', () => {
  for (const file of ['plugin.json', '.claude-plugin/plugin.json'])
    expect(versionOf(file)).toBe(VERSION)
})
