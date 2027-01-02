/**
 * The two bundles of the plugin. The server's (`../dist/main.mjs`, committed), one file for Node 20 or later; and the tool's, which the
 * helper app has inside (`scripts/build-app`). `--out <file>` writes the server's elsewhere, which is how `scripts/check` proves that
 * the committed one is of these sources; `--tool <file>` writes the tool's alone. `--id` prints what the helper app is built from.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = join(import.meta.dir, '..')
const plugin = join(root, '..')
const valueOf = (flag: string): string | undefined => {
  const at = process.argv.indexOf(flag)
  return at < 0 ? undefined : process.argv[at + 1]
}

async function bundled(entry: string, more: Partial<Bun.BuildConfig>): Promise<string> {
  const built = await Bun.build({ entrypoints: [join(root, entry)], ...more })
  const [output] = built.outputs
  if (!built.success || output === undefined) {
    for (const message of built.logs) process.stderr.write(`${message.message}\n`)
    process.exit(1)
  }
  return output.text()
}

const tool = await bundled('apps/macos/src/main.ts', {
  target: 'browser',
  format: 'iife',
  minify: true,
})

/** Everything the helper app is made of. By it the server knows its own helper, and the check that the committed app is of these
 *  sources. */
function idOf(): string {
  const app = join(root, 'apps', 'macos')
  const swift = readdirSync(join(app, 'swift'), { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile())
    .map((one) => join(one.parentPath, one.name))
  const files = [
    ...swift,
    ...['Info.plist', 'entitlements.plist', 'icon.icns'].map((one) => join(app, one)),
  ]
  const sum = createHash('sha256').update(tool)
  for (const file of files.toSorted()) sum.update(relative(app, file)).update(readFileSync(file))
  return sum.digest('hex').slice(0, 12)
}

const id = idOf()
const toolTo = valueOf('--tool')
if (process.argv.includes('--id')) process.stdout.write(`${id}\n`)
else if (toolTo !== undefined) writeFileSync(toolTo, tool)
else {
  const manifest = JSON.parse(
    readFileSync(join(plugin, '.claude-plugin', 'plugin.json'), 'utf8'),
  ) as { version: string }
  const server = await bundled('apps/server/src/main.ts', {
    target: 'node',
    format: 'esm',
    define: { VERSION: 'pluginVersion', HELPER_ID: JSON.stringify(id) },
  })
  const target = valueOf('--out') ?? join(plugin, 'dist', 'main.mjs')
  // The version has a line of its own, which a release alone moves.
  writeFileSync(
    target,
    `#!/usr/bin/env node\nconst pluginVersion = ${JSON.stringify(manifest.version)}\n${server}`,
  )
  process.stdout.write(`built ${target}\n`)
}
