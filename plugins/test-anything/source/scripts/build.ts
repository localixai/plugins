/**
 * The command the plugin ships: `apps/cli/src/main.ts` bundled into one file for Node 20 or later
 * (`../dist/main.js`, committed), with Playwright left outside, since it brings its browsers; the
 * plugin's launcher fetches it on first start. `--out <file>` writes elsewhere, which is how
 * `scripts/check` proves the committed bundle matches the sources.
 */
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')
const flag = process.argv.indexOf('--out')
const target = flag === -1 ? join(root, '..', 'dist', 'main.js') : (process.argv[flag + 1] ?? '')
const scratch = mkdtempSync(join(tmpdir(), 'ta-build-'))
const built = await Bun.build({
  entrypoints: [join(root, 'apps', 'cli', 'src', 'main.ts')],
  outdir: scratch,
  target: 'node',
  format: 'esm',
  external: ['playwright', 'playwright-core'],
})
if (!built.success) {
  for (const message of built.logs) process.stderr.write(`${message.message}\n`)
  process.exit(1)
}
const output = built.outputs[0]
if (output === undefined) throw new Error('the build wrote nothing')
// The source starts with Bun's shebang; the plugin runs it on Node.
const lines = readFileSync(output.path, 'utf8').split('\n')
while (lines[0]?.startsWith('#!') === true || lines[0]?.startsWith('// @bun') === true)
  lines.shift()
writeFileSync(output.path, ['#!/usr/bin/env node', ...lines].join('\n'))
renameSync(output.path, target)
rmSync(scratch, { recursive: true, force: true })
process.stdout.write(`built ${target}\n`)
