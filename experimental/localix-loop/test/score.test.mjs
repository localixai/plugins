import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { excerpt, formatScore, improves, parseScore, reaches, runCommand, measure } from '../lib/score.mjs'

const run = (output, code = 0) => ({ output, code, timedOut: false })

test('auto reads the last score line, with or without a maximum', () => {
  assert.deepEqual(parseScore(run('score: 1 / 3\nmore\nscore: 2 / 3'), 'auto'), { value: 2, max: 3, form: 'line' })
  assert.deepEqual(parseScore(run('Score = 0.913'), 'auto'), { value: 0.913, max: undefined, form: 'line' })
})

test('auto falls back to the exit code', () => {
  assert.deepEqual(parseScore(run('ok', 0), 'auto'), { value: 1, max: 1, form: 'exit' })
  assert.deepEqual(parseScore(run('boom', 2), 'auto'), { value: 0, max: 1, form: 'exit' })
})

test('line mode makes a scorekeeper that fails before its score line an error, never 0', () => {
  assert.deepEqual(parseScore(run('score: 1.57', 0), 'line'), { value: 1.57, max: undefined, form: 'line' })
  assert.match(parseScore(run('RULE codec.mjs imports a module', 2), 'line').error, /no score line in the output \(exit code 2\)/)
})

test('regex mode reads the first group of the last match', () => {
  assert.deepEqual(parseScore(run('val_bpb: 1.20\nval_bpb: 1.13'), 'regex:val_bpb: ([\\d.]+)'), { value: 1.13 })
  assert.ok(parseScore(run('nothing'), 'regex:x=(\\d+)').error)
})

test('a timeout is an error, never a score', () => {
  assert.ok(parseScore({ output: '', code: 124, timedOut: true }, 'auto').error)
  const slow = runCommand('sleep 5', { timeoutSec: 0.3 })
  assert.equal(slow.timedOut, true)
})

test('improves honours direction and the noise margin', () => {
  assert.equal(improves(5, 4, { direction: 'higher', minDelta: 0 }), true)
  assert.equal(improves(4, 4, { direction: 'higher', minDelta: 0 }), false)
  assert.equal(improves(4.05, 4, { direction: 'higher', minDelta: 0.1 }), false)
  assert.equal(improves(1.1, 1.2, { direction: 'lower', minDelta: 0 }), true)
  assert.equal(reaches(3, 3, 'higher'), true)
  assert.equal(reaches(0.9, 1, 'lower'), true)
  assert.equal(reaches(5, undefined, 'higher'), false)
})

test('measure takes the median of several runs', () => {
  const result = measure(
    { run: 'node -e "console.log(\'score: \' + (process.hrtime()[1] % 3 === 9 ? 0 : 7))"', parse: 'auto', runs: 3, timeoutSec: 20 },
    {},
  )
  assert.equal(result.value, 7)
})

test('excerpt prefers failure lines and stays short', () => {
  const text = ['ok 1', 'ok 2', 'not ok 3 - login refreshes', 'Error: expected 200, got 401', 'ok 4'].join('\n')
  assert.equal(excerpt(text), 'not ok 3 - login refreshes\nError: expected 200, got 401')
  assert.ok(excerpt('x'.repeat(5000)).length <= 1601)
  assert.equal(formatScore(2, 3), '2 / 3')
  assert.equal(formatScore(0.5), '0.5')
})

test('a scorekeeper that leaves a process running is done when it exits, and the process is stopped', () => {
  const marker = `localix-loop-leftover-${process.pid}`
  const run = runCommand(`sh -c 'exec -a ${marker} sleep 30' & echo "score: 1 / 1"`, { cwd: process.cwd(), timeoutSec: 20 })
  assert.equal(run.timedOut, false)
  assert.equal(run.code, 0)
  assert.ok(run.ms < 10_000, `waited ${run.ms} ms for a process it left behind`)
  assert.match(run.output, /score: 1 \/ 1/)
  const left = spawnSync('pgrep', ['-f', marker], { encoding: 'utf8' }).stdout.trim()
  assert.equal(left, '', 'the leftover process still runs')
})

test('a scorekeeper that runs past its timeout is stopped and reported as timed out', () => {
  const run = runCommand('sleep 10', { cwd: process.cwd(), timeoutSec: 1 })
  assert.equal(run.timedOut, true)
  assert.ok(run.ms < 5_000)
})
