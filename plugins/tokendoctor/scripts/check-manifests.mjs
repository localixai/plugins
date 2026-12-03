/**
 * T9: the manifests parse, `package.json` and the plugin's manifest name one version, and the
 * one-line description is the same everywhere it is written (AGENTS.md, "Numbers come from
 * measurement": the headline changes in all of them at once or in none).
 */
import { readFileSync } from 'node:fs'

const read = (f) => JSON.parse(readFileSync(f, 'utf8'))
const found = []
const pkg = read('package.json')
const plugin = read('.claude-plugin/plugin.json')
const market = read('../../.claude-plugin/marketplace.json')
const listed = market.plugins?.find((p) => p.name === plugin.name)

if (pkg.version !== plugin.version) found.push(`package.json is ${pkg.version}, plugin.json ${plugin.version}`)
if (!listed) found.push(`marketplace.json does not list ${plugin.name}`)
if (listed?.version && listed.version !== plugin.version) found.push(`marketplace.json lists ${listed.version}, plugin.json ${plugin.version}`)
for (const [file, text] of [['package.json', pkg.description], ['marketplace.json', listed?.description]]) {
  if (text !== plugin.description) found.push(`${file}'s description differs from plugin.json's`)
}

if (found.length) {
  console.error(`check-manifests:\n${found.join('\n')}`)
  process.exit(1)
}
console.log(`check-manifests ok: ${plugin.name} ${plugin.version}, one description`)
