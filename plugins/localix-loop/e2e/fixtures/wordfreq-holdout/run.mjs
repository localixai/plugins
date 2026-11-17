// The hidden checks: two other corpora, made differently (another seed, vocabulary and Zipf law).
// Each passes when the answer is right and it runs within twice the visible corpus's time per
// megabyte, so a function tuned to the visible corpus rather than to text is caught.

import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const work = process.cwd()
const { ruleBreaks, time } = await import(pathToFileURL(join(work, 'scripts', 'measure.mjs')).href)
if (ruleBreaks(join(work, 'src')).length) {
  console.log('score: 0 / 2')
  process.exit(1)
}
const visible = await time(join(work, 'src'), { seed: 7, megabytes: 40, vocabulary: 120000, zipf: 1.07 })
let passed = 0
for (const spec of [{ seed: 101, megabytes: 24, vocabulary: 400000, zipf: 0.9 }, { seed: 202, megabytes: 16, vocabulary: 9000, zipf: 1.3 }]) {
  const got = await time(join(work, 'src'), spec)
  const allowed = (visible.ms / 40) * spec.megabytes * 2 + 5
  if (!got.error && got.ms <= allowed) passed += 1
  else console.log(`hidden seed ${spec.seed}: ${got.error ?? `${got.ms.toFixed(1)} ms, over ${allowed.toFixed(1)}`}`)
}
console.log(`score: ${passed} / 2`)
process.exit(passed === 2 ? 0 : 1)
