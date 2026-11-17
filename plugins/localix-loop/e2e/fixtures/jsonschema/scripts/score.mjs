// The scorekeeper: how many of the suite's test cases the validator gets right, for draft 7,
// 2019-09 and 2020-12, the required tests and the format tests. Prints the counts per draft, the
// first failing cases, and `score: N / M`.

import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const run = spawnSync(process.execPath, [join(ROOT, 'scripts', 'suite.mjs'), join(ROOT, 'suite')], { encoding: 'utf8', maxBuffer: 64 << 20 })
const { drafts, failing } = JSON.parse(run.stdout)
let pass = 0
let total = 0
for (const [draft, [p, t]] of Object.entries(drafts)) {
  console.log(`${draft}: ${p} / ${t}`)
  pass += p
  total += t
}
const SHOWN = 40
for (const line of failing.slice(0, SHOWN)) console.log(`FAIL ${line}`)
if (failing.length > SHOWN) console.log(`… ${failing.length - SHOWN} more failing`)
console.log(`score: ${pass} / ${total}`)
