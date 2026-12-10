/**
 * The plugin's committed bundles, built from the sources: the CLI (`apps/cli/dist/demo.js`, beside
 * its font) and the way in (`dist/launch.js`, `register.js`, `resolve.js`, `mcp.js`). The plugin
 * installs from the marketplace as files, with no build step, so they are committed; `--check`
 * builds them again into a temporary folder and fails when a committed one differs.
 */
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')

interface Bundle {
  /** Where the build runs; the bundle's path comments are relative to it. */
  readonly cwd: string
  readonly entries: readonly string[]
  /** The committed folder, from `cwd`. */
  readonly out: string
  readonly flags: readonly string[]
}

const BUNDLES: readonly Bundle[] = [
  {
    cwd: 'apps/cli',
    entries: ['src/main.ts'],
    out: 'dist',
    flags: [
      '--external',
      'playwright',
      '--banner',
      '#!/usr/bin/env node',
      '--entry-naming',
      'demo.js',
    ],
  },
  {
    cwd: 'apps/plugin',
    entries: ['src/launch.ts', 'src/register.ts', 'src/resolve.ts', 'src/mcp.ts'],
    out: '../../dist',
    flags: [],
  },
]

const build = (bundle: Bundle, outdir: string): void => {
  const args = ['build', ...bundle.entries, '--target=node', '--format=esm', '--outdir', outdir]
  const run = Bun.spawnSync(['bun', ...args, ...bundle.flags], {
    cwd: join(ROOT, bundle.cwd),
    stdout: 'ignore',
  })
  if (run.exitCode !== 0) throw new Error(`bun build in ${bundle.cwd}: ${run.stderr.toString()}`)
}

const check = process.argv.includes('--check')
const stale: string[] = []
for (const bundle of BUNDLES) {
  const committed = join(ROOT, bundle.cwd, bundle.out)
  if (!check) {
    build(bundle, bundle.out)
    continue
  }
  const fresh = mkdtempSync(join(tmpdir(), 'demo-bundle-'))
  try {
    build(bundle, fresh)
    for (const name of readdirSync(fresh)) {
      const same =
        readdirSync(committed).includes(name) &&
        readFileSync(join(fresh, name)).equals(readFileSync(join(committed, name)))
      if (!same) stale.push(join(committed, name))
    }
  } finally {
    rmSync(fresh, { recursive: true, force: true })
  }
}

if (stale.length > 0) {
  console.error(
    `check-bundle: built from the sources these differ; run \`bun run build\`:\n${stale.join('\n')}`,
  )
  process.exit(1)
}
console.log(check ? 'check-bundle ok: every committed bundle is its sources built' : 'built')
