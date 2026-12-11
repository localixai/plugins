// Throwaway repositories for the tests. No commits: the loop never needs one, and the person's
// commit signing stays out of the tests.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { gitOk } from '../lib/git.mjs'

/** A repository holding `files` ({ path: text }), all staged. */
export function makeRepo(files = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'localix-loop-test-'))
  gitOk(dir, ['init', '-q'])
  writeFiles(dir, files)
  gitOk(dir, ['add', '-A'])
  return dir
}

export function writeFiles(dir, files) {
  for (const [path, text] of Object.entries(files)) {
    const full = join(dir, path)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, text)
  }
}

export const read = (dir, path) => readFileSync(join(dir, path), 'utf8')
export const exists = (dir, path) => existsSync(join(dir, path))
export const remove = (dir) => rmSync(dir, { recursive: true, force: true })

/**
 * A project whose scorekeeper counts how many of `checks.json`'s expected lines `out.txt` holds:
 * `score: N / M`. The agent's job in these tests is to write the right lines.
 */
export function scoredProject(extra = {}) {
  return makeRepo({
    'checks.json': JSON.stringify(['alpha', 'beta', 'gamma']),
    'score.mjs': [
      "import { readFileSync, existsSync } from 'node:fs'",
      "const want = JSON.parse(readFileSync('checks.json', 'utf8'))",
      "const have = existsSync('out.txt') ? readFileSync('out.txt', 'utf8').split('\\n') : []",
      'const pass = want.filter((line) => have.includes(line)).length',
      'console.log(`score: ${pass} / ${want.length}`)',
      'process.exit(pass === want.length ? 0 : 1)',
    ].join('\n'),
    'out.txt': '',
    '.localix-loop.json': JSON.stringify({
      goal: 'out.txt holds every line checks.json expects',
      score: { run: 'node score.mjs' },
      protect: ['checks.json', 'score.mjs'],
      budget: { iterations: 10, plateau: 4 },
    }),
    ...extra,
  })
}
