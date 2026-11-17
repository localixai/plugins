// The scorekeeper: runs the test suite with bun and prints how many tests pass, `score: N / M`.
// The failing tests' lines come first, so the loop can show what still fails.

import { spawnSync } from 'node:child_process'

const run = spawnSync('bun', ['test'], { encoding: 'utf8', timeout: 300_000 })
const output = `${run.stdout ?? ''}${run.stderr ?? ''}`
const failing = output.split('\n').filter((line) => line.startsWith('(fail)'))
for (const line of failing.slice(0, 40)) console.log(line)
if (failing.length > 40) console.log(`… ${failing.length - 40} more failing`)

const pass = Number(/^\s*(\d+) pass/m.exec(output)?.[1] ?? NaN)
const fail = Number(/^\s*(\d+) fail/m.exec(output)?.[1] ?? 0)
if (!Number.isFinite(pass)) {
  console.log(output.slice(-2000))
  console.log('bun test did not report a count')
  process.exit(2)
}
console.log(`score: ${pass} / ${pass + fail}`)
process.exit(fail === 0 ? 0 : 1)
