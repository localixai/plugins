/**
 * The repository's files as git sees them, tracked and new but never ignored, so every check reads
 * the same set by hand, in a hook and in CI.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'

export function repoFiles() {
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  return out.split('\n').filter((f) => f && existsSync(f)).sort()
}

/** The plugin's own code: what ships and what checks it, not the site or the bench. */
export function sources() {
  return repoFiles().filter((f) => /^(lib|hooks|scripts|test|tests)\/.+\.(mjs|ts)$/.test(f) || /^bin\/tokendoctor-[a-z-]+$/.test(f))
}

/** Lines that are code: not blank, not only a comment. */
export function codeLines(text) {
  return text.split('\n').filter((line) => {
    const t = line.trim()
    return t.length > 0 && !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*') && !t.startsWith('#!')
  })
}
