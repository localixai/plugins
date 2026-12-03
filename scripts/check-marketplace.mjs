/**
 * The marketplace is the hub's one list of plugins: every entry's folder exists and holds a plugin
 * of the same name, and the entry's description is the plugin's own, word for word.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (f) => JSON.parse(readFileSync(f, 'utf8'))
const market = read('.claude-plugin/marketplace.json')
const found = []

if (market.name !== 'localix-lab') found.push(`the marketplace is named ${market.name}, not localix-lab`)
for (const entry of market.plugins ?? []) {
  const manifest = join(entry.source, '.claude-plugin', 'plugin.json')
  if (!existsSync(manifest)) {
    found.push(`${entry.name}: no ${manifest}`)
    continue
  }
  const plugin = read(manifest)
  if (plugin.name !== entry.name) found.push(`${entry.name}: ${manifest} names ${plugin.name}`)
  if (plugin.description !== entry.description) found.push(`${entry.name}: the description differs from ${manifest}'s`)
  if (entry.source !== `./plugins/${entry.name}`) found.push(`${entry.name}: the source is ${entry.source}, not ./plugins/${entry.name}`)
}

if (found.length) {
  console.error(`check-marketplace:\n${found.join('\n')}`)
  process.exit(1)
}
console.log(`check-marketplace ok: ${market.plugins.map((p) => p.name).join(', ')}`)
