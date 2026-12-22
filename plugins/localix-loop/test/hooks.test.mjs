// The hook scripts as Claude Code runs them: JSON on stdin, JSON (or nothing) on stdout.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { git } from '../lib/git.mjs'
import { start } from '../lib/lifecycle.mjs'
import { scoredProject, writeFiles, remove } from './helpers.mjs'

const scripts = fileURLToPath(new URL('../scripts/', import.meta.url))

function hook(name, input) {
  const run = spawnSync(process.execPath, [`${scripts}${name}`], { input: JSON.stringify(input), encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
  return run.stdout.trim() === '' ? null : JSON.parse(run.stdout)
}

/** The gate as Claude Code runs it: `node` marks whether Node may be found, so a call that must not start it shows. */
function gate(input, { node = true, cwd = '/', env = {} } = {}) {
  const path = node ? process.env.PATH : '/usr/bin:/bin'
  const text = typeof input === 'string' ? input : JSON.stringify(input)
  const run = spawnSync(`${scripts}gate`, [], { input: text, encoding: 'utf8', cwd, env: { ...process.env, CLAUDE_PROJECT_DIR: '', PATH: path, ...env } })
  assert.equal(run.status, 0, run.stderr)
  return { answer: run.stdout.trim() === '' ? null : JSON.parse(run.stdout), said: run.stderr }
}

/** A worktree of `dir` at `path`, by the files `git worktree add` leaves: the command itself needs a commit first. */
function linkWorktree(dir, path) {
  const own = join(dir, '.git', 'worktrees', 'wt')
  mkdirSync(own, { recursive: true })
  mkdirSync(path)
  writeFileSync(join(own, 'HEAD'), 'ref: refs/heads/wt\n')
  writeFileSync(join(own, 'commondir'), '../..\n')
  writeFileSync(join(own, 'gitdir'), `${join(path, '.git')}\n`)
  writeFileSync(join(path, '.git'), `gitdir: ${own}\n`)
}

test('the gate starts the guard only in a session with a loop, wherever it works in the repository', () => {
  const dir = scoredProject()
  const elsewhere = mkdtempSync(join(tmpdir(), 'localix-loop-link-'))
  try {
    const call = (cwd, session_id = 'S') => ({ session_id, cwd, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: join(dir, 'checks.json'), content: '[]' } })
    assert.equal(gate(call(dir)).answer, null, 'no loop yet')
    start({ cwd: dir, sessionId: 'S', allowDirty: true })
    const denied = (r) => assert.equal(r.answer?.hookSpecificOutput.permissionDecision, 'deny')
    denied(gate(call(dir)))
    mkdirSync(join(dir, 'src', 'deep'), { recursive: true })
    denied(gate(call(join(dir, 'src', 'deep'))))
    symlinkSync(join(dir, 'src'), join(elsewhere, 'src'))
    denied(gate(call(join(elsewhere, 'src'))))
    denied(gate(call(elsewhere), { env: { CLAUDE_PROJECT_DIR: dir } }))
    denied(gate(call(elsewhere), { cwd: dir }))
    // A quote in the folder's name is an escape in the JSON: the guard looks for itself.
    denied(gate({ ...call(dir), cwd: `${dir}/"x"` }, { env: { CLAUDE_PROJECT_DIR: dir } }))
    const worktree = join(elsewhere, 'wt')
    linkWorktree(dir, worktree)
    assert.equal(git(worktree, ['rev-parse', '--is-inside-work-tree']).code, 0, 'git takes it for a worktree')
    denied(gate(call(worktree)))
    // Another session of the same repository, and one with no repository at all, never start Node.
    for (const input of [call(dir, 'other'), call('/'), call(dirname(elsewhere)), '', '{}', 'not json']) {
      const r = gate(input, { node: false })
      assert.equal(r.answer, null)
      assert.equal(r.said, '', 'Node was not looked for')
    }
  } finally {
    remove(dir)
    remove(elsewhere)
  }
})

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
    const edit = { ...base, agent_type: 'localix-loop:checker', tool_name: 'Edit', tool_input: { file_path: `${dir}/out.txt` } }
    assert.equal(hook('guard.mjs', edit).hookSpecificOutput.permissionDecision, 'deny')
    assert.equal(gate({ ...edit, session_id: 'other' }).answer.hookSpecificOutput.permissionDecision, 'deny', 'the checker is held in any session')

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
