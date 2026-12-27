import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { metered } from '../lib/run.mjs'
import { opened, program, tryIt } from './helpers.mjs'

const loss = (value) => `echo "loss: ${value}"\n`

test('a better score cannot be paid for with what a limit protects', (t) => {
  const cwd = opened(t, { limits: { loss: { atMostTimes: 1.1 } } }, { 'prog.sh': program(100, 'n * n', loss(10)) })
  const entry = tryIt(cwd, { 'prog.sh': program(20, 'n * n', loss(12)) })
  assert.equal(entry.verdict, 'over')
  assert.match(entry.why, /loss in square is 1\.2 times the original's; the limit is at most 1\.1 times/)
  assert.equal(tryIt(cwd, { 'prog.sh': program(50, 'n * n', loss(11)) }).verdict, 'better')
})

test('when the original is outside a limit, being inside it comes before the score', (t) => {
  const cwd = opened(t, { limits: { loss: { atMost: 5 } } }, { 'prog.sh': program(100, 'n * n', loss(10)) })
  assert.equal(tryIt(cwd, { 'prog.sh': program(150, 'n * n', loss(4)) }).verdict, 'fits')
  assert.equal(tryIt(cwd, { 'prog.sh': program(20, 'n * n', loss(9)) }).verdict, 'over')
  assert.equal(tryIt(cwd, { 'prog.sh': program(90, 'n * n', loss(5)) }).verdict, 'better')
})

test('at least: a quality that may not fall', (t) => {
  const quality = (value) => `echo "quality: ${value}"\n`
  const cwd = opened(t, { limits: { quality: { atLeastTimes: 0.99 } } }, { 'prog.sh': program(100, 'n * n', quality(0.8)) })
  assert.equal(tryIt(cwd, { 'prog.sh': program(50, 'n * n', quality(0.7)) }).verdict, 'over')
  assert.equal(tryIt(cwd, { 'prog.sh': program(50, 'n * n', quality(0.8)) }).verdict, 'better')
})

test('the judge measures peak memory itself', { skip: existsSync('/usr/bin/time') ? false : 'there is no /usr/bin/time here' }, (t) => {
  const hold = (megabytes) => `Buffer.alloc(${megabytes}e6).fill(1)\nconsole.log('done')\n`
  const cwd = opened(t, { score: 'memory', minGain: 0.05, scenarios: [{ name: 'hold', run: 'node hold.js' }] }, { 'hold.js': hold(200) })
  const entry = tryIt(cwd, { 'hold.js': hold(1) })
  assert.equal(entry.verdict, 'better')
  const { holder, challenger } = entry.medians.hold
  assert.ok(holder.memory - challenger.memory > 150e6, `${holder.memory} → ${challenger.memory}`)
})

test('a gain bought with more cores is seen, and can be refused', { skip: metered ? false : 'there is no /usr/bin/time here' }, (t) => {
  // The score is printed, so a busy machine changes nothing: only the processor time is measured.
  const burn = (cost, processes) => `if (!process.argv[2]) { const { spawn } = require('node:child_process'); for (let i = 0; i < ${processes}; i += 1) spawn(process.execPath, [__filename, 'x'], { stdio: 'ignore' }); console.log('done'); console.error('cost: ${cost}') } else while (process.cpuUsage().user < 200e3);\n`
  const cwd = opened(t, { limits: { cpu: { atMostTimes: 1.3 } }, scenarios: [{ name: 'burn', run: 'node burn.js' }] }, { 'burn.js': burn(100, 1) })
  const entry = tryIt(cwd, { 'burn.js': burn(50, 4) })
  assert.equal(entry.verdict, 'over')
  assert.match(entry.why, /cpu in burn is [\d.]+ times the original's; the limit is at most 1\.3 times/)
})

test('while both are outside a limit, further out is no gain and nearer is one', (t) => {
  const cwd = opened(t, { limits: { loss: { atMost: 5 } } }, { 'prog.sh': program(100, 'n * n', loss(8)) })
  assert.equal(tryIt(cwd, { 'prog.sh': program(20, 'n * n', loss(900)) }).verdict, 'over')
  const nearer = tryIt(cwd, { 'prog.sh': program(110, 'n * n', loss(6)) })
  assert.deepEqual([nearer.verdict, nearer.leads], ['nearer', true])
  assert.equal(tryIt(cwd, { 'prog.sh': program(50, 'n * n', loss(6)) }).verdict, 'better')
})
