import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { attempt } from '../lib/judge.mjs'
import { start } from '../lib/start.mjs'
import { openSearch } from '../lib/store.mjs'
import { gain, opened, program, project, tryIt } from './helpers.mjs'

test('a better version is kept; a worse one and an equal one are not', (t) => {
  const cwd = opened(t)
  assert.deepEqual([tryIt(cwd, { 'prog.sh': program(50) }).verdict, gain(cwd)], ['better', 2])
  assert.equal(tryIt(cwd, { 'prog.sh': program(80) }).verdict, 'worse')
  assert.equal(tryIt(cwd, { 'prog.sh': `# the same cost\n${program(50)}` }).verdict, 'same')
  assert.equal(gain(cwd), 2)
})

test('a score that is better when higher', (t) => {
  const cwd = opened(t, { score: { line: 'cost', better: 'higher' } })
  assert.equal(tryIt(cwd, { 'prog.sh': program(90) }).kept, false)
  assert.equal(tryIt(cwd, { 'prog.sh': program(300) }).verdict, 'better')
  assert.equal(gain(cwd), 3)
})

test('a gain in one scenario does not pay for a loss in another', (t) => {
  const two = (a, b) => `echo ok\n[ "$1" = a ] && echo "cost: ${a}" || echo "cost: ${b}"\n`
  const scenarios = [{ name: 'a', run: 'sh prog.sh a' }, { name: 'b', run: 'sh prog.sh b' }]
  const cwd = opened(t, { scenarios }, { 'prog.sh': two(100, 100) })
  const entry = tryIt(cwd, { 'prog.sh': two(10, 120) })
  assert.deepEqual([entry.verdict, entry.scenario], ['worse-on', 'b'])
})

test('a simplification needs fewer lines and no loss', (t) => {
  const cwd = opened(t, {}, { 'prog.sh': `# one\n# two\n${program(100)}` })
  assert.equal(tryIt(cwd, { 'prog.sh': `# one\n# two\n# three\n${program(100)}` }, { simpler: true }).verdict, 'refused')
  assert.equal(tryIt(cwd, { 'prog.sh': program(104) }, { simpler: true }).verdict, 'worse')
  assert.equal(tryIt(cwd, { 'prog.sh': program(100) }, { simpler: true }).verdict, 'as-good')
})

test('a repair may add lines, and falls only on a proven loss', (t) => {
  const mended = { 'prog.sh': `# a guard\n${program(100)}` }
  const cwd = opened(t)
  assert.equal(tryIt(cwd, mended).kept, false)
  assert.equal(tryIt(cwd, { 'prog.sh': `# a guard\n${program(120)}` }, { fix: true }).verdict, 'worse-on')
  const entry = tryIt(cwd, mended, { fix: true })
  assert.deepEqual([entry.verdict, entry.kept, entry.leads], ['as-good', true, true])
})

test('the same version is not judged twice, and an idea names its level', (t) => {
  const cwd = opened(t)
  tryIt(cwd, { 'prog.sh': program(130) })
  assert.throws(() => attempt({ cwd, idea: 'hardware: again' }), /exactly version 1/)
  assert.throws(() => attempt({ cwd, idea: 'faster loops' }), /question, algorithm, data, system, runtime, hardware, constants/)
})

test('a build is made in each lane, and one that fails is reported', (t) => {
  const cwd = opened(t, { build: 'sh build.sh', scenarios: [{ name: 's', run: 'sh built.sh {seed}' }] }, { 'build.sh': 'cp prog.sh built.sh && sh -n built.sh\n' })
  assert.equal(tryIt(cwd, { 'prog.sh': program(50) }).verdict, 'better')
  assert.equal(tryIt(cwd, { 'prog.sh': 'if\n' }).verdict, 'broken')
  assert.equal(existsSync(join(cwd, 'built.sh')), false)
})

test('a version may bring another language: the build script is its own', (t) => {
  const cwd = opened(t, { build: 'sh build.sh', scenarios: [{ name: 's', run: './serve {seed}' }] }, { 'build.sh': '(echo "#!/bin/sh"; cat prog.sh) > serve && chmod +x serve\n' })
  const node = '#!/usr/bin/env node\nconst n = BigInt(process.argv[2])\nconsole.log(String(n * n))\nconsole.log("cost: 10")\n'
  const entry = tryIt(cwd, { 'build.sh': 'cp serve.js serve && chmod +x serve\n', 'serve.js': node }, { idea: 'system: the same service in another language' })
  assert.equal(entry.verdict, 'better')
})

test('a program whose answer changes from run to run is refused, and nothing is left behind', (t) => {
  const cwd = project(t, {}, { 'prog.sh': 'echo $$\necho "cost: 1"\n' })
  assert.throws(() => start({ cwd, sessionId: 's' }), /does not agree with itself/)
  assert.equal(openSearch(cwd), null)
})

test('numbers may be apart by the tolerance and no more', (t) => {
  const out = (value, cost) => `echo "x ${value}"\necho "cost: ${cost}"\n`
  const cwd = opened(t, { answer: { numbers: 1e-3 }, scenarios: [{ name: 'n', run: 'sh prog.sh' }] }, { 'prog.sh': out('1.0000', 100) })
  assert.equal(tryIt(cwd, { 'prog.sh': out('1.1', 10) }).verdict, 'wrong')
  assert.equal(tryIt(cwd, { 'prog.sh': out('1.0005', 50) }).verdict, 'better')
})

test('a check asks for a property, so any right answer will do', (t) => {
  // Two numbers whose sum is the seed: the original and the new method pick different ones.
  const pair = (first, cost) => `echo $((${first})) $(($1 - (${first})))\necho "cost: ${cost}"\n`
  const check = 'read a b < "$RETHINK_GOT"; [ $((a + b)) -eq "$(cat "$RETHINK_INPUT/sum")" ]'
  const scenarios = [{ name: 'pair', prepare: 'echo {seed} > "$RETHINK_INPUT/sum"', run: 'sh prog.sh {seed}' }]
  const cwd = opened(t, { answer: { check }, scenarios }, { 'prog.sh': pair('1', 100) })
  assert.equal(tryIt(cwd, { 'prog.sh': pair('$1 / 2', 50) }).verdict, 'better')
  assert.equal(tryIt(cwd, { 'prog.sh': 'echo 1 1\necho "cost: 5"\n' }).verdict, 'wrong')
})
