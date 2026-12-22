import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { handle } from '../lib/hooks.mjs'
import { loadSettings, maxOf, OPTIONS } from '../lib/settings.mjs'
import { readState, updateState } from '../lib/state.mjs'
import { tmp } from './helpers.mjs'

const CLI = fileURLToPath(new URL('../scripts/dispatch.mjs', import.meta.url))
const saved = (cfg, options, id = 'dispatch@localix-lab') => writeFileSync(join(cfg, 'settings.json'), JSON.stringify({ pluginConfigs: { [id]: { options } } }))

test('defaults, then the settings file, then what Claude Code passes a hook', () => {
  const cfg = tmp()
  assert.deepEqual(loadSettings({}, cfg).values, { maxAgents: 2, routeAgents: true, limitAgents: false, trackAgents: true, restoreQueue: true, days: 30 })
  saved(cfg, { max_agents: 3, route_agents: false, days: '14' })
  const file = loadSettings({}, cfg)
  assert.equal(file.values.maxAgents, 3)
  assert.equal(file.values.routeAgents, false)
  assert.equal(file.values.days, 14)
  assert.equal(file.sources.maxAgents, 'settings (dispatch@localix-lab)')
  const hook = loadSettings({ CLAUDE_PLUGIN_OPTION_MAX_AGENTS: '5', CLAUDE_PLUGIN_OPTION_ROUTE_AGENTS: 'true' }, cfg)
  assert.equal(hook.values.maxAgents, 5)
  assert.equal(hook.values.routeAgents, true)
  assert.equal(hook.sources.maxAgents, 'hook')
})

test('values out of bounds are clamped; nonsense falls back', () => {
  const cfg = tmp()
  saved(cfg, { max_agents: 99, days: 0, route_agents: 'maybe' }, 'dispatch@inline')
  const s = loadSettings({}, cfg)
  assert.equal(s.values.maxAgents, 8)
  assert.equal(s.values.days, 1)
  assert.equal(s.values.routeAgents, true)
})

test("a session's own limit wins over the setting", () => {
  const s = loadSettings({}, tmp())
  assert.equal(maxOf({ max: 0 }, s), 2)
  assert.equal(maxOf({ max: 4 }, s), 4)
})

const busyEnv = (extra) => ({ CLAUDE_CONFIG_DIR: tmp(), ...extra })
function busySession(data) {
  updateState(data, 's', (st) => {
    st.workers = { a1: { busy: true }, a2: { busy: true } }
  })
}
const agentCall = { session_id: 's', tool_name: 'Agent', tool_input: { subagent_type: 'general-purpose', description: 'x', prompt: 'y' } }
const deps = { live: () => new Map(), paths: () => [], buildIndex: () => {} }

test('no limit unless the person sets one: limit_agents, or a session its own', () => {
  const data = tmp()
  busySession(data)
  const on = { CLAUDE_PLUGIN_OPTION_LIMIT_AGENTS: 'true' }
  const call = (prompt) => ({ ...agentCall, tool_input: { ...agentCall.tool_input, prompt } })
  assert.equal(handle('agent', agentCall, data, busyEnv(), deps), '', 'Claude Code runs as many as it likes')
  assert.match(handle('agent', agentCall, data, busyEnv(on), deps), /"deny".*2 agents are at work/)
  assert.equal(handle('agent', call('z'), data, busyEnv({ ...on, CLAUDE_PLUGIN_OPTION_MAX_AGENTS: '3' }), deps), '')
  updateState(data, 's', (st) => {
    st.max = 1
  })
  assert.match(handle('agent', call('own limit'), data, busyEnv(), deps), /the most this session runs at once \(1\)/)
})

test('a search at work takes no place under the limit', () => {
  const on = { CLAUDE_PLUGIN_OPTION_LIMIT_AGENTS: 'true' }
  const ask = (max) => {
    const data = tmp()
    updateState(data, 's', (st) => {
      st.workers = { a1: { busy: true, type: 'general-purpose' }, a2: { busy: true, type: 'Explore' } }
    })
    return handle('agent', agentCall, data, busyEnv({ ...on, CLAUDE_PLUGIN_OPTION_MAX_AGENTS: max }), deps)
  }
  assert.equal(ask('2'), '')
  assert.match(ask('1'), /1 agent is at work \(a1\)/)
})

test('a call let through takes its place at once: two made in one message do not both pass a limit of one', () => {
  const data = tmp()
  updateState(data, 's', (st) => {
    st.max = 1
  })
  const call = (prompt, type = 'general-purpose') => handle('agent', { ...agentCall, tool_input: { subagent_type: type, description: 'x', prompt } }, data, busyEnv(), deps)
  assert.equal(call('a search', 'Explore'), '', 'a search takes no place')
  assert.equal(call('first'), '')
  assert.match(call('second'), /1 agent is at work \(one just starting\)/)
  // Its start takes the place over, its stop frees it.
  const event = { session_id: 's', agent_id: 'a1', agent_type: 'general-purpose' }
  handle('start', event, data, busyEnv(), deps)
  assert.deepEqual(readState(data, 's').starting, [])
  assert.match(call('third'), /1 agent is at work \(a1\)/)
  handle('stop', event, data, busyEnv(), deps)
  assert.equal(call('fourth'), '')
  // An agent that starts while the next call is being looked at is at work too.
  handle('start', event, data, busyEnv(), deps)
  handle('stop', event, data, busyEnv(), deps)
  assert.equal(call('sixth'), '')
  const meanwhile = { ...deps, buildIndex: () => handle('start', { ...event, agent_id: 'a2' }, data, busyEnv(), deps) } // the hook's last step before it decides
  assert.match(handle('agent', { ...agentCall, tool_input: { subagent_type: 'general-purpose', description: 'x', prompt: 'seventh' } }, data, busyEnv(), meanwhile), /1 agent is at work \(a2\)/)
  handle('stop', { ...event, agent_id: 'a2' }, data, busyEnv(), deps)
  // One that never started (refused by the person, or by another hook) does not hold the place for good.
  updateState(data, 's', (st) => {
    st.starting = [Date.now() - 60_000]
  })
  assert.equal(call('fifth'), '')
})

test('route_agents and limit_agents both off: the hook does nothing at all', () => {
  const data = tmp()
  busySession(data)
  let built = 0
  const off = busyEnv({ CLAUDE_PLUGIN_OPTION_ROUTE_AGENTS: 'false', CLAUDE_PLUGIN_OPTION_LIMIT_AGENTS: 'false' })
  assert.equal(handle('agent', agentCall, data, off, { ...deps, buildIndex: () => built++ }), '')
  assert.equal(built, 0, 'no index is built when routing is off')
})

test('track_agents off records nothing; restore_queue off gives no brief', () => {
  const data = tmp()
  handle('start', { session_id: 't', agent_id: 'a1', agent_type: 'general-purpose' }, data, busyEnv({ CLAUDE_PLUGIN_OPTION_TRACK_AGENTS: 'false' }))
  assert.equal(existsSync(join(data, 'sessions')), false)
  updateState(data, 's', (st) => {
    st.tasks.push({ id: 't1', text: 'x', priority: 1, files: [], route: '', state: 'queued', worker: '', seq: 1 })
  })
  assert.notEqual(handle('session', { session_id: 's' }, data, busyEnv()), '')
  assert.equal(handle('session', { session_id: 's' }, data, busyEnv({ CLAUDE_PLUGIN_OPTION_RESTORE_QUEUE: 'false' })), '')
})

test('dispatch config and dispatch max follow the settings file', () => {
  const cfg = tmp()
  const data = tmp()
  saved(cfg, { max_agents: 3 })
  const run = (...a) => spawnSync('node', [CLI, ...a, '--data', data, '--session', 's'], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: cfg } }).stdout
  assert.match(run('config'), /max_agents = 3 {2}\(settings \(dispatch@localix-lab\)\)/)
  assert.match(run('next'), /at work: 0 of 3/)
  assert.match(run('max', '1'), /at most 1/)
  assert.match(run('next'), /at work: 0 of 1/)
  assert.match(run('max', 'default'), /follows the max_agents setting: 3/)
  assert.equal(readState(data, 's').max, 0)
})

test("the manifest's userConfig and the code's options are the same six, with the same defaults", () => {
  const manifest = JSON.parse(readFileSync(new URL('../.claude-plugin/plugin.json', import.meta.url), 'utf8'))
  const declared = Object.fromEntries(Object.entries(manifest.userConfig).map(([k, v]) => [k, v.default]))
  const code = Object.fromEntries(Object.values(OPTIONS).map((o) => [o.key, o.default]))
  assert.deepEqual(declared, code)
  for (const o of Object.values(OPTIONS)) if (o.kind === 'number') assert.deepEqual([manifest.userConfig[o.key].min, manifest.userConfig[o.key].max], [o.min, o.max])
})
