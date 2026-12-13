import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readState, updateState } from '../lib/state.mjs'
import { handle } from '../lib/hooks.mjs'
import { tmp } from './helpers.mjs'

const HOOK = fileURLToPath(new URL('../scripts/hook.mjs', import.meta.url))

test('nothing to say: no output, and no state for a session that only asked', () => {
  const data = tmp()
  assert.equal(handle('session', { session_id: 's' }, data), '')
  assert.equal(handle('start', { session_id: 's', agent_id: 'h', agent_type: '' }, data), '')
  assert.equal(existsSync(join(data, 'sessions')), false)
})

test('start and stop record the worker; a stop reports its running task', () => {
  const data = tmp()
  updateState(data, 's', (st) => {
    st.tasks.push({ id: 't1', text: 'drawer', priority: 1, files: [], route: 'a1', state: 'running', worker: 'a1', seq: 1 })
  })
  handle('start', { session_id: 's', agent_id: 'a1', agent_type: 'general-purpose' }, data)
  assert.equal(readState(data, 's').workers.a1.busy, true)
  handle('stop', { session_id: 's', agent_id: 'a1', agent_type: 'general-purpose' }, data)
  const st = readState(data, 's')
  assert.equal(st.workers.a1.busy, false)
  assert.equal(st.tasks[0].state, 'reported')
  handle('stop', { session_id: 's', agent_id: 'helper', agent_type: '' }, data)
  assert.equal(readState(data, 's').workers.helper, undefined, "Claude Code's own helpers are not workers")
})

test('after a compaction the dispatcher gets its queue back', () => {
  const data = tmp()
  updateState(data, 's', (st) => {
    st.tasks.push({ id: 't1', text: 'phone drawer', priority: 0, files: [], route: '', state: 'queued', worker: '', seq: 1 })
  })
  const out = JSON.parse(handle('session', { session_id: 's' }, data))
  assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart')
  assert.match(out.hookSpecificOutput.additionalContext, /t1 P0 queued: phone drawer/)
  assert.match(out.hookSpecificOutput.additionalContext, /Goes now: t1 → new/)
})

test('the hook process swallows bad input and exits 0', () => {
  const out = execFileSync('node', [HOOK, 'start'], { input: 'not json', env: { ...process.env, CLAUDE_PLUGIN_DATA: tmp() } })
  assert.equal(String(out), '')
})
