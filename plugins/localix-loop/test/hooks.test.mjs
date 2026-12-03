// The hook scripts as Claude Code runs them: JSON on stdin, JSON (or nothing) on stdout.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { start } from '../lib/lifecycle.mjs'
import { scoredProject, writeFiles, remove } from './helpers.mjs'

const scripts = fileURLToPath(new URL('../scripts/', import.meta.url))

function hook(name, input) {
  const run = spawnSync(process.execPath, [`${scripts}${name}`], { input: JSON.stringify(input), encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  return run.stdout.trim() === '' ? null : JSON.parse(run.stdout)
}

test('every hook is silent in a session without a loop', () => {
  const dir = scoredProject()
  try {
    const base = { session_id: 'nobody', cwd: dir }
    assert.equal(hook('stop.mjs', { ...base, hook_event_name: 'Stop', last_assistant_message: 'done' }), null)
    assert.equal(hook('guard.mjs', { ...base, hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: `${dir}/score.mjs` } }), null)
    assert.equal(hook('session.mjs', { ...base, hook_event_name: 'SessionStart', source: 'compact' }), null)
    assert.equal(hook('stop.mjs', { session_id: 'x', cwd: '/' }), null, 'outside a repository too')
  } finally {
    remove(dir)
  }
})

test('the hooks answer in the shapes Claude Code reads', () => {
  const dir = scoredProject()
  try {
    start({ cwd: dir, sessionId: 'S', allowDirty: true })
    const base = { session_id: 'S', cwd: dir }

    const denied = hook('guard.mjs', { ...base, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: `${dir}/checks.json`, content: '[]' } })
    assert.equal(denied.hookSpecificOutput.hookEventName, 'PreToolUse')
    assert.equal(denied.hookSpecificOutput.permissionDecision, 'deny')
    assert.match(denied.hookSpecificOutput.permissionDecisionReason, /checks\.json is protected/)
    assert.equal(hook('guard.mjs', { ...base, hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: `${dir}/out.txt` } }), null)
    const checker = hook('guard.mjs', { ...base, agent_type: 'localix-loop:checker', tool_name: 'Edit', tool_input: { file_path: `${dir}/out.txt` } })
    assert.equal(checker.hookSpecificOutput.permissionDecision, 'deny')

    const brief = hook('session.mjs', { ...base, hook_event_name: 'SessionStart', source: 'compact' })
    assert.match(brief.hookSpecificOutput.additionalContext, /conversation was just summarized/)

    writeFiles(dir, { 'out.txt': 'alpha\n' })
    const going = hook('stop.mjs', { ...base, hook_event_name: 'Stop', stop_hook_active: false, last_assistant_message: '<loop-note>alpha</loop-note>' })
    assert.equal(going.hookSpecificOutput.hookEventName, 'Stop')
    assert.match(going.hookSpecificOutput.additionalContext, /iteration 2 of 10/)
    assert.ok(going.hookSpecificOutput.additionalContext.length < 10000)
    assert.match(going.systemMessage, /kept, score 1 \/ 3/)
    assert.equal(going.decision, undefined, 'continuing is feedback, not a block')

    writeFiles(dir, { 'out.txt': 'alpha\nbeta\ngamma\n' })
    const done = hook('stop.mjs', { ...base, hook_event_name: 'Stop', stop_hook_active: true, last_assistant_message: '' })
    assert.equal(done.hookSpecificOutput, undefined, 'a finished loop lets the turn end')
    assert.match(done.systemMessage, /localix-loop done/)
  } finally {
    remove(dir)
  }
})

test('a judge that cannot judge stops the loop instead of waving the work through', () => {
  const dir = scoredProject()
  try {
    start({ cwd: dir, sessionId: 'S', allowDirty: true })
    writeFiles(dir, { 'out.txt': 'alpha\n' })
    remove(`${dir}/.git/localix-loop/loops`)
    const result = hook('stop.mjs', { session_id: 'S', cwd: dir, hook_event_name: 'Stop', last_assistant_message: '' })
    assert.equal(result, null, 'with its state gone there is no loop left to judge')
  } finally {
    remove(dir)
  }
})
