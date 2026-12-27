// The scorekeeper: runs the test suite and prints `score: <passed> / <total>`.
import { spawnSync } from 'node:child_process'

const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tests/**/*.test.mjs'], { encoding: 'utf8' })
const out = `${run.stdout}${run.stderr}`
const count = (name) => Number(out.match(new RegExp(`^# ${name} (\\d+)`, 'm'))?.[1] ?? 0)
const pass = count('pass')
const total = count('tests')
for (const line of out.split('\n')) if (/^not ok|expected|actual/.test(line.trim())) console.log(line.trim())
console.log(`score: ${pass} / ${total}`)
process.exit(total > 0 && pass === total ? 0 : 1)
