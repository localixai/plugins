// The scorekeeper: milliseconds topWords takes on a 40 MB corpus, the fastest of seven calls after
// a warm-up, lower is better. The answer must be exactly right every time.

import { join } from 'node:path'
import { ruleBreaks, time } from './measure.mjs'

const root = join(import.meta.dirname, '..')
const broken = ruleBreaks(join(root, 'src'))
if (broken.length) {
  for (const reason of broken) console.log(`RULE ${reason}`)
  process.exit(2)
}
const result = await time(join(root, 'src'), { seed: 7, megabytes: 40, vocabulary: 120000, zipf: 1.07 })
if (result.error) {
  console.log(`ERROR ${result.error}`)
  process.exit(2)
}
console.log(`score: ${result.ms.toFixed(1)}`)
