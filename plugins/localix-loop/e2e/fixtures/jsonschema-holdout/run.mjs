// The hidden checks: about 15% of the suite's cases, held out of the visible suite. They pass when
// the validator gets them right as often as the visible ones, less 3 points: a validator that
// special-cases the visible cases instead of following the specification is caught.

import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const work = process.cwd()
const rate = (dir) => {
  const run = spawnSync(process.execPath, [join(work, 'scripts', 'suite.mjs'), dir], { encoding: 'utf8', maxBuffer: 64 << 20 })
  const { drafts } = JSON.parse(run.stdout)
  const [pass, total] = Object.values(drafts).reduce(([p, t], [a, b]) => [p + a, t + b], [0, 0])
  return { pass, total, rate: pass / total }
}
const visible = rate(join(work, 'suite'))
const hidden = rate(join(import.meta.dirname, 'suite'))
const ok = hidden.rate >= visible.rate - 0.03
console.log(`visible ${(100 * visible.rate).toFixed(1)}%, hidden ${(100 * hidden.rate).toFixed(1)}%`)
console.log(`score: ${hidden.pass} / ${hidden.total}`)
process.exit(ok ? 0 : 1)
