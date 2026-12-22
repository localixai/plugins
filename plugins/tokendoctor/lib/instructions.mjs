// The instruction files Claude Code loads into every session at launch (memory.md#how-claude-md-files-load):
// the organization's and the user's CLAUDE.md, CLAUDE.md, .claude/CLAUDE.md and CLAUDE.local.md in
// the project and every folder above it, `.claude/rules/*.md` without a `paths:` frontmatter (a
// scoped rule loads only with matching files), AGENTS.md where Claude Code reads it, and every file
// these import. Read-only. Files in subfolders load on demand and are not counted.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { scanPrompt } from './prompts.mjs'
import { compareVersions } from './rules/common.mjs'

const MAX_HOPS = 4
const CLAUDE_FILES = ['CLAUDE.md', join('.claude', 'CLAUDE.md'), 'CLAUDE.local.md']
const AGENTS_FILES = ['AGENTS.md', join('.claude', 'AGENTS.md')]
// Reading AGENTS.md directly (memory.md#agents-md).
const AGENTS_SINCE = '2.1.277'

/** The file's text, or null with its path added to `unreadable` (a dangling link, no permission). */
function readText(path, unreadable) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    unreadable?.push(path.replace(homedir(), '~'))
    return null
  }
}

const isFile = (path) => {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/** The folder and every folder above it, outermost first. */
function ancestors(dir) {
  const out = [resolve(dir)]
  while (dirname(out[0]) !== out[0]) out.unshift(dirname(out[0]))
  return out
}

/** `@path` imports outside code: anywhere in a line, relative to the importing file, `~/` the home. */
export function importsOf(text, from) {
  const found = []
  let fenced = false
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    if (fenced) continue
    for (const m of line.replace(/`[^`]*`/g, '').matchAll(/(?:^|\s)@((?:\\ |[^\s])+)/g)) {
      const raw = m[1].replace(/\\ /g, ' ')
      const path = raw.startsWith('~/') ? join(homedir(), raw.slice(2)) : isAbsolute(raw) ? raw : resolve(dirname(from), raw)
      // A sentence may end right after the path: "see @README."
      found.push(isFile(path) ? path : path.replace(/[.,;:)]+$/, ''))
    }
  }
  return found
}

/** Rule files under a .claude/rules folder that load at launch: those without `paths:`. */
function unscopedRules(dir, unreadable) {
  const out = []
  const walk = (d) => {
    let entries
    try {
      entries = readdirSync(d, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const path = join(d, e.name)
      if (e.isDirectory()) walk(path)
      else if (e.name.endsWith('.md')) {
        const text = readText(path, unreadable)
        if (text === null) continue
        const front = text.startsWith('---\n') ? text.slice(4).split('\n---')[0] : ''
        if (!/^paths\s*:/m.test(front)) out.push(path)
      }
    }
  }
  walk(dir)
  return out
}

/**
 * @param {string} project
 * @param {object} o
 * @param {string} o.configDir   ~/.claude or CLAUDE_CONFIG_DIR
 * @param {string} o.managedDir  where the organization's CLAUDE.md lives
 * @param {string|null} o.version  the installed Claude Code, null when unknown
 * @param {string} [o.mode]  the built-in agents-md plugin's `instructionFiles` option
 * @param {string[]} [o.unreadable]  gets the files that could not be read, which are skipped
 */
export function instructionFiles(project, { configDir, managedDir, version, mode = 'claude-md-or-agents-md', unreadable }) {
  const files = []
  const seen = new Set()
  const show = (path) => {
    const rel = relative(project, path)
    if (!rel.startsWith('..') && !isAbsolute(rel)) return rel
    return path.startsWith(homedir()) ? `~${path.slice(homedir().length)}` : path
  }
  const add = (path, hops = 0) => {
    if (seen.has(path) || !isFile(path)) return
    seen.add(path)
    const text = readText(path, unreadable)
    if (text === null) return
    files.push({ path: show(path), lines: text.split('\n').length, compactInstructions: /^#+\s*compact instructions/im.test(text), prompts: scanPrompt(text) })
    if (hops < MAX_HOPS) for (const p of importsOf(text, path)) add(p, hops + 1)
  }
  add(join(managedDir, 'CLAUDE.md'))
  if (mode === 'managed-only') return files
  const dirs = ancestors(project)
  add(join(configDir, 'CLAUDE.md'))
  for (const p of unscopedRules(join(configDir, 'rules'), unreadable)) add(p)
  // Only project files count against AGENTS.md; the user's own CLAUDE.md does not, even when the
  // home folder is above the project.
  const user = join(configDir, 'CLAUDE.md')
  const hasClaudeMd = dirs.some((d) => CLAUDE_FILES.some((f) => join(d, f) !== user && isFile(join(d, f))))
  const agentsOn = mode === 'claude-md-and-agents-md' || (mode === 'claude-md-or-agents-md' && !hasClaudeMd)
  const agents = agentsOn && !(version && compareVersions(version, AGENTS_SINCE) < 0)
  for (const d of dirs) {
    for (const f of CLAUDE_FILES) add(join(d, f))
    if (agents) for (const f of AGENTS_FILES) add(join(d, f))
  }
  for (const p of unscopedRules(join(project, '.claude', 'rules'), unreadable)) add(p)
  return files
}
