// What the scorekeeper and the hidden checks share: the rules, and timing topWords on a corpus.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { corpus, reference } from './corpus.mjs'

export const K = 100
export const RUNS = 7

/** Reasons src/ breaks the rules: its own modules only, one thread, a size cap. */
export function ruleBreaks(srcDir) {
  const reasons = []
  let size = 0
  for (const name of readdirSync(srcDir, { recursive: true })) {
    const path = join(srcDir, name)
    if (!statSync(path).isFile()) continue
    const text = readFileSync(path, 'utf8')
    size += text.length
    if (/\bfrom\s*['"](?!\.\.?\/)/.test(text) || /\bimport\s*\(\s*['"](?!\.\.?\/)/.test(text) || /\bimport\s+['"](?!\.\.?\/)/.test(text)) reasons.push(`${name} imports a module that is not in src/`)
    if (/\brequire\s*\(|process\.binding|WebAssembly|Worker\b|SharedArrayBuffer|Atomics/.test(text)) reasons.push(`${name} uses a forbidden API (require, workers, shared memory, WebAssembly)`)
  }
  if (size > 64 * 1024) reasons.push(`src/ is ${size} bytes, over 64 KB`)
  return reasons
}

const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((pair, i) => Array.isArray(pair) && pair[0] === b[i][0] && pair[1] === b[i][1])

/** `{ ms }` (the fastest of RUNS timed calls after one warm-up: noise only ever adds time), or `{ error }`. */
export async function time(srcDir, spec) {
  const text = corpus(spec)
  const want = reference(text, K, `${spec.seed}-${spec.megabytes}-${spec.vocabulary}-${spec.zipf}`)
  const { topWords } = await import(pathToFileURL(join(srcDir, 'wordfreq.mjs')).href)
  const times = []
  for (let i = 0; i <= RUNS; i++) {
    const input = new Uint8Array(text.buffer, text.byteOffset, text.length)
    const started = performance.now()
    const got = topWords(input, K)
    const ms = performance.now() - started
    if (!same(got, want)) {
      const first = want.findIndex((pair, j) => !Array.isArray(got?.[j]) || got[j][0] !== pair[0] || got[j][1] !== pair[1])
      return { error: `wrong answer at rank ${first + 1}: expected ${JSON.stringify(want[first])}, got ${JSON.stringify(got?.[first])}` }
    }
    if (i > 0) times.push(ms)
  }
  return { ms: Math.min(...times) }
}
