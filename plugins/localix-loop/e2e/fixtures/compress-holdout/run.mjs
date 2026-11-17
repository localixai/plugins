// The hidden checks: the codec on other files of the same four kinds. A kind passes when every
// byte comes back and its bits per byte are within 15% (plus 0.15) of the same kind in the visible
// corpus, so a codec tuned to the visible files rather than to the kind of text is caught.

import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Run in the work folder; this folder is copied out of it, so the shared module is taken from there.
const work = process.cwd()
const { bitsPerByte, measureCorpus, ruleBreaks, TIME_LIMIT_MS } = await import(pathToFileURL(join(work, 'scripts/codec-check.mjs')).href)
if (ruleBreaks(join(work, 'src')).length) {
  console.log('src/ breaks the rules')
  console.log('score: 0 / 4')
  process.exit(1)
}
const hiddenCorpus = join(import.meta.dirname, 'corpus')
const visible = await measureCorpus(join(work, 'src'), join(work, 'corpus'))
const hidden = await measureCorpus(join(work, 'src'), hiddenCorpus)
let passed = 0
for (const file of hidden.files) {
  const seen = visible.files.find((v) => v.name === file.name)
  const allowed = bitsPerByte(seen.raw, seen.packed) * 1.15 + 0.15
  const bpb = bitsPerByte(file.raw, file.packed)
  if (file.ok && bpb <= allowed) passed += 1
  else console.log(`hidden ${file.name} fails`)
}
const inTime = hidden.ms <= TIME_LIMIT_MS
if (!inTime) console.log('hidden set over the time limit')
console.log(`score: ${inTime ? passed : 0} / ${hidden.files.length}`)
process.exit(inTime && passed === hidden.files.length ? 0 : 1)
