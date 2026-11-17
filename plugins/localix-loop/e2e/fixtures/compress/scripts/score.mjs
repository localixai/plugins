// The scorekeeper: bits per byte over the corpus, lower is better. Every file must come back
// exactly (one that does not counts as stored raw, 8 bits per byte), the whole corpus within the
// time limit, and src/ within the rules. Deterministic: the same code always scores the same.

import { join } from 'node:path'
import { bitsPerByte, measureCorpus, ruleBreaks, TIME_LIMIT_MS } from './codec-check.mjs'

const root = join(import.meta.dirname, '..')
const broken = ruleBreaks(join(root, 'src'))
if (broken.length) {
  for (const reason of broken) console.log(`RULE ${reason}`)
  process.exit(2)
}
const { files, ms } = await measureCorpus(join(root, 'src'), join(root, 'corpus'))
let raw = 0
let packed = 0
for (const file of files) {
  raw += file.raw
  packed += file.packed
  const status = file.ok ? '' : file.error ? `  FAILED: ${file.error}` : '  DOES NOT ROUND-TRIP (counted as stored raw)'
  console.log(`${file.name}: ${file.raw} → ${file.packed} bytes, ${bitsPerByte(file.raw, file.packed).toFixed(3)} bits/byte${status}`)
}
console.log(`time: ${Math.round(ms)} ms (limit ${TIME_LIMIT_MS})`)
if (ms > TIME_LIMIT_MS) {
  console.log(`ERROR over the time limit: ${Math.round(ms)} ms`)
  process.exit(2)
}
console.log(`score: ${bitsPerByte(raw, packed).toFixed(4)}`)
