/**
 * The marketplace is the hub's one list of plugins (H2). An entry is either a folder under
 * `plugins/` (current) or `experimental/`, or a plugin of another Localix Lab repository (`git-subdir` or `github` source, pinned
 * to a tag or commit). Either way its name is the plugin's and its description the plugin's own,
 * word for word; an external one is compared when the repository's sibling clone is here, and the
 * comparison is skipped, said so, where it is not (CI). Every entry has a category, by which
 * Claude Code's plugin browser sorts it, and a place in the README.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (f) => JSON.parse(readFileSync(f, 'utf8'))
const market = read('.claude-plugin/marketplace.json')
const found = []
const skipped = []

/** Where the plugin's `.claude-plugin/plugin.json` is, from an entry whose source is an object;
 * undefined, with the problem noted, when the source is not one this hub takes. */
function external(entry) {
  const { source } = entry
  const at = (repo, path) => ({ repo, path })
  const refused = (why) => void found.push(`${entry.name}: ${why}`)
  if (source.source === 'git-subdir' && typeof source.path === 'string') {
    const m = /^https:\/\/github\.com\/localixai\/([\w.-]+?)(?:\.git)?$/.exec(source.url ?? '')
    if (!m) return refused(`the url ${source.url} is not a localixai repository's https address (owner/name is cloned over SSH, which fails without a key)`)
    if (/(^|\/)\.\.(\/|$)|^\//.test(source.path)) return refused(`the path ${source.path} leaves the repository`)
    return at(m[1], source.path)
  }
  if (source.source === 'github') {
    const m = /^localixai\/([\w.-]+)$/.exec(source.repo ?? '')
    if (!m) return refused(`the repo ${source.repo} is not a localixai repository`)
    return at(m[1], '')
  }
  found.push(`${entry.name}: the source is not a folder of plugins/ or experimental/, a git-subdir (url, path) or a github (repo) source`)
}

function checkExternal(entry) {
  const where = external(entry)
  if (!where) return
  const { ref, sha } = entry.source
  if (!/^v\d+\.\d+\.\d+$/.test(ref ?? '') && !/^[0-9a-f]{40}$/.test(sha ?? '')) {
    found.push(`${entry.name}: the source is not pinned: ref is a tag vX.Y.Z (or sha a full commit), not ${ref ?? 'the default branch'}`)
  }
  const manifest = join('..', where.repo, where.path, '.claude-plugin', 'plugin.json')
  if (!existsSync(manifest)) return skipped.push(`${entry.name} (no clone at ../${where.repo})`)
  const plugin = read(manifest)
  if (plugin.name !== entry.name) found.push(`${entry.name}: ${manifest} names ${plugin.name}`)
  if (plugin.description !== entry.description) found.push(`${entry.name}: the description differs from ${manifest}'s`)
}

function checkLocal(entry) {
  const manifest = join(entry.source, '.claude-plugin', 'plugin.json')
  if (!existsSync(manifest)) return found.push(`${entry.name}: no ${manifest}`)
  const plugin = read(manifest)
  if (plugin.name !== entry.name) found.push(`${entry.name}: ${manifest} names ${plugin.name}`)
  if (plugin.description !== entry.description) found.push(`${entry.name}: the description differs from ${manifest}'s`)
  const status = /^\.\/(plugins|experimental)\/([^/]+)$/.exec(entry.source)
  if (status?.[2] !== entry.name) found.push(`${entry.name}: the source is ${entry.source}, not ./plugins/${entry.name} or ./experimental/${entry.name}`)
  if ((status?.[1] === 'experimental') !== (entry.tags ?? []).includes('experimental')) found.push(`${entry.name}: the tag "experimental" goes with the folder experimental/, and only with it`)
}

const readme = readFileSync('README.md', 'utf8')
if (market.name !== 'localix-lab') found.push(`the marketplace is named ${market.name}, not localix-lab`)
for (const entry of market.plugins ?? []) {
  if (!entry.category) found.push(`${entry.name}: no category`)
  const link = typeof entry.source === 'string' ? entry.source.slice(2) : `https://github.com/localixai/${entry.name}`
  if (!readme.includes(`href="${link}"`) && !readme.includes(`](${link})`)) found.push(`${entry.name}: not in README.md`)
  if (typeof entry.source === 'string') checkLocal(entry)
  else checkExternal(entry)
}

if (found.length) {
  console.error(`check-marketplace:\n${found.join('\n')}`)
  process.exit(1)
}
console.log(`check-marketplace ok: ${market.plugins.map((p) => p.name).join(', ')}`)
if (skipped.length) console.log(`check-marketplace: description not compared with the plugin's own for ${skipped.join(', ')}`)
