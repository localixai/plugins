/**
 * The marketplace is the hub's one list of plugins (H2). An entry is either a folder under
 * `plugins/` or a plugin of another Localix Lab repository (`git-subdir` or `github` source, pinned
 * to a tag or commit). Either way its name is the plugin's and its description the plugin's own,
 * word for word; an external one is compared when the repository's sibling clone is here, and the
 * comparison is skipped, said so, where it is not (CI). Every entry has a category, by which
 * Claude Code's plugin browser sorts it. A plugin's folder is what a person gets (H6): no file over
 * 5 MB, and nothing at its top that Claude Code would warn about or not load.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const read = (f) => JSON.parse(readFileSync(f, 'utf8'))
const market = read('.claude-plugin/marketplace.json')
const found = []
const skipped = []
const LOCK = 'Claude Code takes it for packages to install, and warns; the workspace belongs in source/'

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
  found.push(`${entry.name}: the source is not ./plugins/${entry.name}, a git-subdir (url, path) or a github (repo) source`)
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
  if (entry.source !== `./plugins/${entry.name}`) found.push(`${entry.name}: the source is ${entry.source}, not ./plugins/${entry.name}`)
  checkFolder(entry)
}

/** What Claude Code copies and looks at when a person installs the plugin (H6): the folder's files as git has them. */
const MAX_BYTES = 5 * 1024 * 1024
const AT_THE_TOP = { 'CLAUDE.md': 'Claude Code does not load it from a plugin', 'bun.lock': LOCK, 'package-lock.json': LOCK, 'npm-shrinkwrap.json': LOCK }
function checkFolder({ name, source }) {
  for (const [file, why] of Object.entries(AT_THE_TOP)) if (existsSync(join(source, file))) found.push(`${name}: ${file} at its top: ${why}`)
  const files = execFileSync('git', ['ls-files', '-z', '--', source], { encoding: 'utf8' }).split('\0').filter(Boolean)
  for (const file of files) if (existsSync(file) && statSync(file).size > MAX_BYTES) found.push(`${name}: ${file} is over 5 MB: Anthropic's directory refuses the plugin`)
}

if (market.name !== 'localix-lab') found.push(`the marketplace is named ${market.name}, not localix-lab`)
for (const entry of market.plugins ?? []) {
  if (!entry.category) found.push(`${entry.name}: no category`)
  if (typeof entry.source === 'string') checkLocal(entry)
  else checkExternal(entry)
}

if (found.length) {
  console.error(`check-marketplace:\n${found.join('\n')}`)
  process.exit(1)
}
console.log(`check-marketplace ok: ${market.plugins.map((p) => p.name).join(', ')}`)
if (skipped.length) console.log(`check-marketplace: description not compared with the plugin's own for ${skipped.join(', ')}`)
