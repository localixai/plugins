/**
 * Every plugin's folder has one shape (H7) and is fit to be installed as it stands (H6). Claude Code
 * copies the folder as git has it: so no file over 5 MB, and nothing at its top that Claude Code would
 * warn about or not load. The names a folder may have at its top are the table below: a new one takes
 * its row first. And every link and picture of our Markdown leads to a file and a heading that exist
 * (H8); a plugin's stay inside its folder, since that is all a person has of it.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'

const market = JSON.parse(readFileSync('.claude-plugin/marketplace.json', 'utf8'))
const plugins = market.plugins.filter((p) => typeof p.source === 'string').map((p) => ({ name: p.name, dir: `${p.source.slice(2)}/` }))
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter((f) => f && existsSync(f))
const found = []

/** What every plugin has. */
const REQUIRED = [
  '.claude-plugin/plugin.json', '.claude-plugin/icon.png', 'README.md', 'CHANGELOG.md', 'AGENTS.md', 'SECURITY.md', 'LICENSE',
  'assets/logo.svg', 'assets/logo-light.svg', 'docs/getting-started.md',
]
/** What may stand at a plugin's top, and what it is. */
const TOP = {
  '.claude-plugin': 'the manifest and the icon',
  '.claude': "the guide, for an agent working in the folder",
  '.gitignore': 'what this plugin alone leaves behind',
  '.mcp.json': "Claude Code's MCP servers",
  'plugin.json': 'the Agent Plugins manifest', 'hooks.json': "the Agent Plugins hooks", 'mcp.json': 'the Agent Plugins MCP servers',
  'README.md': '', 'CHANGELOG.md': '', 'AGENTS.md': '', 'SECURITY.md': '', LICENSE: '',
  'package.json': 'the commands to work on it', 'tsconfig.json': '', types: 'types its editor needs',
  skills: '', agents: '', hooks: '', bin: 'commands on the PATH of Claude\'s shell',
  lib: 'the code that decides', runtime: 'the code of a page it writes', scripts: 'entry points and checks', templates: 'files it writes for a person',
  source: 'the workspace dist/ is built from', dist: 'the committed bundle',
  assets: 'the logo and the pictures', docs: 'the docs, a page a file',
  test: 'the tests; the hooks module\'s in test/mod/', e2e: 'runs with a model', fixtures: 'apps to try it on',
  bench: 'measurements and their results', results: 'measured runs', examples: 'worked examples', config: 'data the checks read',
}
const LOCK = 'Claude Code takes it for packages to install, and warns; the workspace belongs in source/'
const ELSEWHERE = {
  'CLAUDE.md': 'Claude Code does not load it from a plugin (.claude/CLAUDE.md is for working on it)',
  'bun.lock': LOCK, 'package-lock.json': LOCK, 'npm-shrinkwrap.json': LOCK,
  'CONTRIBUTING.md': "the repository's own is enough; what is this plugin's goes into its AGENTS.md",
  'SUPPORT.md': "the repository's own is enough",
  tests: 'tests are in test/',
}
const MAX_BYTES = 5 * 1024 * 1024
const same = (a, b) => readFileSync(a).equals(readFileSync(b))

for (const folder of ['plugins', 'experimental']) {
  for (const name of new Set(tracked.filter((file) => file.startsWith(`${folder}/`)).map((file) => file.split('/')[1]))) {
    if (!plugins.some((p) => p.dir === `${folder}/${name}/`)) found.push(`${folder}/${name}: not in the marketplace; a plugin that is no longer offered goes to archive/`)
  }
}
for (const { name, dir } of plugins) {
  const files = tracked.filter((file) => file.startsWith(dir))
  for (const file of REQUIRED) if (!files.includes(dir + file)) found.push(`${name}: no ${file}`)
  for (const top of new Set(files.map((file) => file.slice(dir.length).split('/')[0]))) {
    if (top in ELSEWHERE) found.push(`${name}: ${top} at its top: ${ELSEWHERE[top]}`)
    else if (!(top in TOP)) found.push(`${name}: ${top} at its top has no row in scripts/check-plugins.mjs`)
  }
  for (const file of files) if (statSync(file).size > MAX_BYTES) found.push(`${file}: over 5 MB, which Anthropic's directory refuses`)
  // A plugin's logo is its own mark, white for a dark page and near-black for a light one, never the lab's.
  const [dark, light] = ['logo.svg', 'logo-light.svg'].map((logo) => files.includes(`${dir}assets/${logo}`) ? readFileSync(`${dir}assets/${logo}`, 'utf8') : null)
  if (dark !== null && dark === readFileSync('assets/logo.svg', 'utf8')) found.push(`${dir}assets/logo.svg: the lab's logo, not the plugin's own mark`)
  if (dark !== null && light !== null && dark.replaceAll('#fff', '#0E0E0F') !== light) found.push(`${dir}assets/logo-light.svg: not the mark of logo.svg in the dark ink`)
}

/** GitHub's id of a heading: its words lower-cased, punctuation dropped, spaces to hyphens. */
const slug = (heading) => heading.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-')
const prose = (text) => text.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '``')
const anchors = (file) => new Set(readFileSync(file, 'utf8').replace(/^(```|~~~)[\s\S]*?^\1/gm, '').split('\n').flatMap((line) => /^#{1,6} (.+)$/.exec(line)?.[1] ?? []).map(slug))
/** Markdown that is a bench's or a test's material, not ours to read. */
const MATERIAL = /^(plugins|experimental)\/(tokendoctor\/bench\/(tasks|results)|localix-loop\/e2e|[^/]+\/source\/fixtures|[^/]+\/examples\/[^/]+\/bench)\//
let links = 0
for (const file of tracked.filter((f) => f.endsWith('.md') && !MATERIAL.test(f))) {
  const text = prose(readFileSync(file, 'utf8'))
  const targets = [...text.matchAll(/\]\(([^)\s]+)\)/g), ...text.matchAll(/(?:src|srcset|href)="([^"]+)"/g)].map((m) => m[1])
  for (const target of targets) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue
    links += 1
    const [path, hash] = target.split('#')
    const to = path ? normalize(join(dirname(file), decodeURIComponent(path))).replace(/\/$/, '') : file
    if (to.startsWith('..') || !(tracked.includes(to) || tracked.some((f) => f.startsWith(`${to}/`)))) found.push(`${file}: ${target} leads nowhere`)
    else if (/^(plugins|experimental|archive)\/[^/]+\//.test(file) && !to.startsWith(file.split('/').slice(0, 2).join('/'))) found.push(`${file}: ${target} leaves the plugin's folder; link it by its address`)
    else if (hash && to.endsWith('.md') && !anchors(to).has(decodeURIComponent(hash))) found.push(`${file}: ${to} has no heading #${hash}`)
  }
}

if (found.length) {
  console.error(`check-plugins:\n${found.join('\n')}`)
  process.exit(1)
}
console.log(`check-plugins ok: ${plugins.length} folders of one shape, ${links} links`)
