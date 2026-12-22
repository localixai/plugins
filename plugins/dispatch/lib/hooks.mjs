// What each hook does. SubagentStart and SubagentStop record which of this session's subagents are
// at work and close a running task as reported. PreToolUse on Agent routes a new agent's work to one
// that already did it, or to the queue (autoroute.mjs). SessionStart, after a compaction or a
// resume, gives the dispatcher its queue back. Each prints nothing unless it has something to say
// (D4), and the hook script swallows any failure (D5).
import { spawn } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { decide, pathsIn, takesPlace } from './autoroute.mjs'
import { indexed, viewOf } from './cli/context.mjs'
import { liveSessions, ownSubagents } from './live.mjs'
import { configDir, dataDir, subagentsDir } from './paths.mjs'
import { PRIORITIES, plan } from './queue.mjs'
import { rank } from './rank.mjs'
import { loadSettings, maxOf } from './settings.mjs'
import { busyOf, hasState, readState, updateState } from './state.mjs'
import { clip } from './text.mjs'

const BRIEF_MAX = 4000
// What the hook reads before an Agent call, at most: more waits for a background index.
const HOOK_READ = 200e6
const BUILD_STALE = 10 * 60e3 // a build marker older than this was left by a build that died
const PASSED_KEEP = 50
const STARTING = 30_000 // ms: an agent let through that has not started by then was refused elsewhere

function brief(state, settings, subs) {
  const open = state.tasks.filter((t) => t.state === 'queued' || t.state === 'running' || t.state === 'reported')
  if (!open.length) return ''
  const p = plan({ tasks: state.tasks, busy: busyOf(state, subs), max: maxOf(state, settings) })
  const lines = ["dispatch: you are this session's dispatcher. The queue, from its state file:"]
  for (const t of open) lines.push(`- ${t.id} ${PRIORITIES[t.priority]} ${t.state}${t.worker ? ` → ${t.worker}` : ''}: ${clip(t.text, 140)}`)
  if (p.go.length) lines.push(`Goes now: ${p.go.map((g) => `${g.task.id} → ${g.worker}`).join(', ')}.`)
  lines.push('Reported tasks wait for you to accept them (dispatch done). `/dispatch:queue` shows the rest.')
  const text = lines.join('\n')
  return text.length > BRIEF_MAX ? `${text.slice(0, BRIEF_MAX - 1)}…` : text
}

function onWorker(event, input, data) {
  const agent = input.agent_id
  // Claude Code's own helpers (prompt suggestions, side questions) stop with no agent type.
  if (!agent || !input.agent_type) return ''
  const now = Date.now()
  updateState(data, input.session_id, (s) => {
    // `started` and `stopped` apart: `dispatch start` tells a stop of this task from an earlier one.
    const was = s.workers[agent] || {}
    s.workers[agent] = { ...was, busy: event === 'start', type: input.agent_type, since: now, [event === 'start' ? 'started' : 'stopped']: now }
    if (event === 'start' && s.starting && takesPlace(input.agent_type)) s.starting.shift()
    if (event === 'stop')
      for (const t of s.tasks) if (t.state === 'running' && t.worker === agent) Object.assign(t, { state: 'reported', ended: now })
  })
  return ''
}

function onAgent(input, data, env, deps, settings) {
  const sid = input.session_id
  if (input.agent_id) return '' // a subagent starting its own helpers is its business
  const { routeAgents, days } = settings.values
  const state = readState(data, sid)
  // A session that set its own limit (`dispatch max <n>`) asked for one.
  const limitAgents = settings.values.limitAgents || state.max > 0
  if (!routeAgents && !limitAgents) return ''
  const root = env.CLAUDE_PLUGIN_ROOT || fileURLToPath(new URL('..', import.meta.url))
  // The command as the model runs it: `dispatch` is on the PATH of Claude's shell (bin/), and with
  // no --data it reads the marketplace install's folder; any other folder (a --plugin-dir session,
  // another marketplace) is named.
  const cmd = data === dataDir('', { ...env, CLAUDE_PLUGIN_DATA: '' }) ? 'dispatch' : `dispatch --data "${data}"`
  const ctx = { cfg: configDir(env), sid, data, days, settings, now: Date.now(), ownSubs: input.transcript_path ? subagentsDir(input.transcript_path) : null }
  const view = viewOf(ctx, deps.live())
  let candidates = []
  if (!routeAgents) {
    // Only the limit is on: no search.
  } else if (existsSync(join(data, 'index.json')) && indexed(ctx, { maxBytes: HOOK_READ }).entries) {
    const text = `${input.tool_input?.description || ''}\n${String(input.tool_input?.prompt || '').slice(0, 4000)}`
    const files = deps.paths(text)
    candidates = rank(ctx.entries, { text, files, cwd: input.cwd }, view, { limit: 12 })
  } else deps.buildIndex(root, data) // no index yet, or more to read than the budget
  const call = { input: input.tool_input || {}, inSubagent: false, candidates, busy: view.busy, cmd, max: maxOf(state, settings), route: routeAgents, limit: limitAgents }
  if (!limitAgents && decide({ ...call, state }).decision !== 'deny') return ''
  // Again on the state under its lock: of two calls made at once, one hears what the other was told,
  // and finds the place the other took, whether its agent has started yet or did while this one searched.
  let d
  updateState(data, sid, (s) => {
    const starting = (s.starting || []).filter((at) => at > ctx.now - STARTING)
    const busy = new Set(view.busy)
    for (const [id, w] of Object.entries(s.workers)) if (w.since >= ctx.now) w.busy ? busy.add(id) : busy.delete(id)
    d = decide({ ...call, state: s, busy, starting: starting.length })
    if (d.notes) s.passed = [...(s.passed || []).filter((k) => !d.notes.includes(k)), ...d.notes].slice(-PASSED_KEEP)
    else if (limitAgents && takesPlace(call.input.subagent_type)) s.starting = [...starting, ctx.now]
  })
  if (d.decision !== 'deny') return ''
  return JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: d.reason } })
}

/**
 * A first index, or a catch-up over the hook's budget, takes up to a minute: it is built in the
 * background, one at a time (a marker made with `wx` keeps a second away; `dispatch index` removes
 * it), and routing starts after.
 */
export function buildIndex(root, data) {
  mkdirSync(data, { recursive: true })
  const marker = join(data, 'index.building')
  const age = Date.now() - (statSync(marker, { throwIfNoEntry: false })?.mtimeMs ?? 0)
  if (age > BUILD_STALE) rmSync(marker, { force: true })
  try {
    closeSync(openSync(marker, 'wx'))
  } catch {
    return false
  }
  spawn(process.execPath, [join(root, 'scripts', 'dispatch.mjs'), 'index', '--data', data], { detached: true, stdio: 'ignore' }).unref()
  return true
}

export const DEPS = { live: () => liveSessions(), paths: pathsIn, buildIndex }

export function handle(event, input, data, env = process.env, deps = DEPS) {
  const sid = input.session_id
  if (!sid) return ''
  const settings = loadSettings(env, configDir(env))
  if (event === 'start' || event === 'stop') return settings.values.trackAgents ? onWorker(event, input, data) : ''
  if (event === 'agent') return onAgent(input, data, env, deps, settings)
  // A resumed session runs in a new process: the subagents of the one before are gone, finished or
  // not (busyOf). Recorded even with no queue, so a killed agent never holds the limit.
  if (event === 'session' && input.source === 'resume' && settings.values.trackAgents)
    updateState(data, sid, (s) => {
      s.resumed = Date.now()
    })
  if (event === 'session' && settings.values.restoreQueue && hasState(data, sid)) {
    const subs = input.transcript_path ? ownSubagents(subagentsDir(input.transcript_path)) : null
    const text = brief(readState(data, sid), settings, subs)
    return text ? JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } }) : ''
  }
  return ''
}
