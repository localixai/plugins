import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { openSearch } from '../lib/store.mjs'
import { opened, program, project, tryIt } from './helpers.mjs'

function hook(name, event) {
  const run = spawnSync('node', [fileURLToPath(new URL(`../scripts/${name}.mjs`, import.meta.url))], { input: JSON.stringify(event), encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  return run.stdout === '' ? null : JSON.parse(run.stdout)
}
const inCodex = (cwd) => {
  const env = { ...process.env, PLUGIN_ROOT: '/plugin' }
  const run = spawnSync('node', [fileURLToPath(new URL('../scripts/stop.mjs', import.meta.url))], { input: JSON.stringify({ cwd, session_id: 's', turn_id: '1' }), encoding: 'utf8', env })
  return JSON.parse(run.stdout)
}
const said = (answer) => answer.hookSpecificOutput.additionalContext

test('the hooks say nothing without a search and to a session that did not open it', (t) => {
  assert.equal(hook('stop', { cwd: project(t), session_id: 's' }), null)
  const cwd = opened(t)
  assert.equal(hook('stop', { cwd, session_id: 'other' }), null)
  assert.equal(hook('session', { cwd, session_id: 'other' }), null)
})

test('a turn’s end goes on with the search, and three turns without a try finish it', (t) => {
  const cwd = opened(t)
  const event = { cwd, session_id: 's' }
  assert.match(said(hook('session', event)), /still open/)
  assert.match(said(hook('stop', event)), /still open/)
  tryIt(cwd, { 'prog.sh': program(130) })
  for (let turn = 0; turn < 3; turn++) assert.match(said(hook('stop', event)), /still open/)
  assert.match(hook('stop', event).systemMessage, /3 turns without a try/)
  assert.equal(openSearch(cwd), null)
})

test('while builders work the turn may end, and the search waits for them', (t) => {
  const cwd = opened(t)
  const event = { cwd, session_id: 's', background_tasks: [{ id: '1', type: 'subagent', status: 'running' }] }
  for (let turn = 0; turn < 5; turn++) assert.equal(hook('stop', event), null)
  assert.ok(openSearch(cwd))
  const server = { ...event, background_tasks: [{ id: '2', type: 'shell', status: 'running', command: 'npm run dev' }] }
  assert.match(said(hook('stop', server)), /still open/)
})

test('Codex is told to go on in its own form', (t) => {
  const answer = inCodex(opened(t))
  assert.equal(answer.decision, 'block')
  assert.match(answer.reason, /still open/)
})
