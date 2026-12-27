/**
 * T7 (LS-ARCH-1): which folder may import which is the table in config/layers.json; a source file in
 * a folder the table lacks fails, so a new folder takes its place there first. `lib/` is the core:
 * it reads Node's own modules and itself, never the commands, the hooks or Claude Code's engine.
 */
import { readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { sources } from './files.mjs'

const layers = JSON.parse(readFileSync('config/layers.json', 'utf8'))
const IMPORT = /(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g
const found = []
/** A path's layer: the folder of the table it is in, the deeper one first (`test/mod` before `test`). */
const folders = Object.keys(layers).sort((a, b) => b.length - a.length)
const layerOf = (path) => folders.find((folder) => path.startsWith(`${folder}/`)) ?? path.split('/')[0]
for (const file of sources()) {
  const layer = layerOf(file)
  const allowed = layers[layer]?.imports
  if (!allowed) {
    found.push(`${file}: folder ${layer}/ is not in config/layers.json`)
    continue
  }
  for (const m of readFileSync(file, 'utf8').matchAll(IMPORT)) {
    const spec = m[1] ?? m[2]
    if (spec.startsWith('node:')) continue
    // A package by its name: `claude-code/testing` is `claude-code`, `@scope/pkg/x` is `@scope/pkg`.
    const target = spec.startsWith('.')
      ? layerOf(normalize(join(dirname(file), spec)))
      : spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/')
    if (target !== layer && !allowed.includes(target)) found.push(`${file}: imports ${spec} (${layer}/ may import ${[layer, ...allowed].join(', ')})`)
  }
}
if (found.length) {
  console.error(`check-layers (LS-ARCH-1, config/layers.json):\n${found.join('\n')}`)
  process.exit(1)
}
console.log(`check-layers ok: ${Object.keys(layers).length} layers, every import allowed`)
