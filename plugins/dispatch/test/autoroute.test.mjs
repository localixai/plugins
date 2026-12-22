import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { callKey, decide, pathsIn } from '../lib/autoroute.mjs'
import { indexed } from '../lib/cli/context.mjs'
import { handle } from '../lib/hooks.mjs'
import { readState, updateState } from '../lib/state.mjs'
import { brief, said, tmp, writeSession, writeSub } from './helpers.mjs'

const call = { subagent_type: 'general-purpose', description: 'Phone drawer', prompt: 'Make packages/ui/src/drawer.tsx open full screen' }
const cand = (extra = {}) => ({ id: 'a9', kind: 'sub', agentType: 'general-purpose', where: 'past-sub', busy: '', title: 'Build the phone drawer', score: 12, terms: ['drawer', 'phone', 'full'], tasks: ['drawer', 'phone', 'full'], files: ['wrote drawer.tsx'], fileStrong: true, age: '2d ago', context: 90000, ...extra })
const base = { input: call, inSubagent: false, state: { max: 2, passed: [] }, busy: new Set(), cmd: 'D' }

test('a warm agent stops the call, with its card and how to wake it', () => {
  const d = decide({ ...base, candidates: [cand()] })
  assert.equal(d.decision, 'deny')
  assert.match(d.reason, /1\. a9: a general-purpose subagent of a past session, 2d ago, 90k context, "Build the phone drawer"\. wrote drawer.tsx; its tasks: drawer, phone, full\./)
  assert.match(d.reason, /Hand the task to 1 instead of a fresh agent: run `D wake a9`, then SendMessage/)
  assert.match(d.reason, /repeat this same Agent call/)
})

test("the stop says how to reach this session's own agent, idle or at work", () => {
  const idle = decide({ ...base, candidates: [cand({ where: 'sub' })] })
  assert.match(idle.reason, /a9: this session's general-purpose subagent, idle/)
  assert.match(idle.reason, /Hand the task to 1 instead of a fresh agent: SendMessage to a9 with this same brief/)
  const busy = decide({ ...base, candidates: [cand({ where: 'sub', busy: 'busy' })] })
  assert.match(busy.reason, /a9 is at work now: `D add "<the task in a line>" --to a9` queues the task for it/)
})

test('the same call repeated goes through: the model chose a fresh agent', () => {
  const d = decide({ ...base, state: { max: 2, passed: [`agent ${callKey(call)}`] }, candidates: [cand()] })
  assert.equal(d.decision, 'allow')
})

test('a call is stopped once for each reason: the limit holds for one repeated after an agent was named', () => {
  const at = { ...base, limit: true, max: 1, candidates: [cand()] }
  const named = decide(at)
  assert.deepEqual(named.notes, [`agent ${callKey(call)}`])
  const again = decide({ ...at, busy: new Set(['a1']), state: { passed: named.notes } })
  assert.match(again.reason, /1 agent is at work/)
  // It cannot wait: it starts, as it was told, and no agent is named to it on the way.
  assert.equal(decide({ ...at, busy: new Set(['a1']), state: { passed: again.notes } }).decision, 'allow')
})

test('weak, busy elsewhere, running sessions and other agent types do not stop it', () => {
  for (const c of [cand({ files: [], fileStrong: false, tasks: ['drawer'] }), cand({ files: ['wrote docs.md (common)'], fileStrong: false, tasks: [] }), cand({ busy: 'busy elsewhere' }), cand({ where: 'peer', kind: 'main' }), cand({ agentType: 'Explore' })])
    assert.equal(decide({ ...base, candidates: [c] }).decision, 'allow', JSON.stringify(c))
  // A past main session can take a general-purpose task.
  assert.equal(decide({ ...base, candidates: [cand({ kind: 'main', where: 'past', agentType: '' })] }).decision, 'deny')
})

test('an agent of another folder does not stop a call, and one far down the list does not either', () => {
  assert.equal(decide({ ...base, candidates: [cand({ away: true, score: 90 })] }).decision, 'allow')
  const weak = (id, score) => cand({ id, score, files: [], fileStrong: false, tasks: [] })
  assert.equal(decide({ ...base, candidates: [weak('b1', 24), weak('b2', 22), cand({ score: 20 })] }).decision, 'allow')
  // One of another folder ahead of it in the list does not push it down.
  assert.match(decide({ ...base, candidates: [cand({ id: 'o1', away: true, score: 90 }), cand({ id: 'o2', away: true, score: 80 }), cand({ score: 60 })] }).reason, /^1\. a9:/m)
})

test('an agent that stands far apart from the rest stops a call whose words are all common', () => {
  const plain = (id, score, extra = {}) => cand({ id, score, files: [], fileStrong: false, tasks: [], ...extra })
  const parent = plain('s1', 48, { kind: 'main', where: 'past', agentType: '' })
  const d = decide({ ...base, candidates: [plain('a1', 72), parent, plain('a2', 15)] })
  assert.match(d.reason, /^1\. a1:/m)
  assert.doesNotMatch(d.reason, /^2\./m, 'its parent session is not a second agent')
  assert.match(d.reason, /do not stop to ask the person/)
  assert.equal(decide({ ...base, candidates: [plain('a1', 72), plain('a2', 40)] }).decision, 'allow', 'the next is too close')
  assert.equal(decide({ ...base, candidates: [plain('a1', 24)] }).decision, 'allow', 'a chance match, alone')
})

test('far ahead is not enough without a like title: one agent in a new folder is far ahead for any task', () => {
  const zebra = cand({ title: 'Zebra stripe counter k97f941', score: 54, files: [], fileStrong: false, tasks: ['k97f941'] })
  const ask = (description) => decide({ ...base, input: { ...call, description }, candidates: [zebra] }).decision
  assert.equal(ask('Giraffe neck k97f941'), 'allow', 'the number of the run is on both, the subject is not')
  assert.equal(ask('Zebra colours'), 'allow', 'one word')
  assert.equal(ask('Zebra stripe width check'), 'deny')
  assert.equal(ask(undefined), 'allow')
})

test('an agent that is only far ahead is offered once a session', () => {
  const far = cand({ id: 'a1', score: 54, files: [], fileStrong: false, tasks: [] })
  const first = decide({ ...base, candidates: [far] })
  assert.deepEqual(first.notes, [`agent ${callKey(call)}`, 'offered a1'])
  const other = { ...base, input: { ...call, prompt: 'Something else altogether' }, state: { passed: first.notes } }
  assert.equal(decide({ ...other, candidates: [far] }).decision, 'allow')
  assert.equal(decide({ ...other, candidates: [cand({ id: 'a1' })] }).decision, 'deny', 'one that did this very work is named again')
  assert.equal(decide({ ...other, candidates: [{ ...far, id: 'a2' }] }).decision, 'deny', 'and so is another agent')
})

test('searches, reviews and forks start fresh; a subagent is left alone', () => {
  for (const t of ['Explore', 'Plan', 'rules-reviewer', 'check-runner', 'fork'])
    assert.equal(decide({ ...base, input: { ...call, subagent_type: t }, candidates: [cand({ agentType: t })] }).decision, 'allow')
  assert.equal(decide({ ...base, inSubagent: true, candidates: [cand()] }).decision, 'allow')
})

test('with max agents at work, a new one is sent to the queue', () => {
  const d = decide({ ...base, limit: true, busy: new Set(['a1', 'a2']), candidates: [] })
  assert.equal(d.decision, 'deny')
  assert.match(d.reason, /2 agents are at work \(a1, a2\)/)
  assert.match(d.reason, /D add "/)
})

test('paths in a brief', () => {
  assert.deepEqual(pathsIn('edit ./packages/ui/src/a.tsx and apps/web/b.css, not v1.2'), ['packages/ui/src/a.tsx', 'apps/web/b.css'])
})

test('the hook end to end: no index yet builds one and lets the call through; then it routes', () => {
  const cfg = tmp()
  const data = tmp()
  const own = writeSession(cfg, '-w', 'me', [brief('lead'), said('ok')])
  writeSub(cfg, '-w', 'old', 'a9', [brief('Build the phone drawer full screen'), said('ok', [['Write', { file_path: '/w/packages/ui/src/drawer.tsx' }]]), said('done')])
  let built = 0
  const deps = { live: () => new Map(), paths: pathsIn, buildIndex: () => built++ }
  const env = { CLAUDE_CONFIG_DIR: cfg, CLAUDE_PLUGIN_ROOT: '/plugin' }
  const input = { session_id: 'me', transcript_path: own, cwd: '/w', tool_name: 'Agent', tool_input: call }
  assert.equal(handle('agent', input, data, env, deps), '')
  assert.equal(built, 1)
  handle('agent', { ...input, tool_input: { ...call, description: 'warm up' } }, data, env, { ...deps, buildIndex: () => {} })
  // The test builds the index itself, as the background run would.
  indexed({ cfg, data, days: 0, now: Date.now() })
  const out = JSON.parse(handle('agent', input, data, env, deps))
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny')
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /a9/)
  assert.deepEqual(readState(data, 'me').passed, [`agent ${callKey(call)}`])
  assert.equal(handle('agent', input, data, env, deps), '', 'the repeat goes through')
  // Two calls made at once run two hooks: what the other wrote after this one read the state counts.
  const twin = { ...call, description: 'Phone drawer, twice' }
  const other = { ...deps, live: () => (updateState(data, 'me', (s) => s.passed.push(`agent ${callKey(twin)}`)), new Map()) }
  assert.equal(handle('agent', { ...input, tool_input: twin }, data, env, other), '')
  assert.equal(handle('agent', { ...input, agent_id: 'sub1' }, data, env, deps), '')
})

test("the stop's command is `dispatch`, with --data only for a folder other than the marketplace install's", () => {
  const cfg = tmp()
  const own = writeSession(cfg, '-w', 'me', [brief('lead'), said('ok')])
  writeSub(cfg, '-w', 'old', 'a9', [brief('Build the phone drawer full screen'), said('ok', [['Write', { file_path: '/w/packages/ui/src/drawer.tsx' }]]), said('done')])
  const deps = { live: () => new Map(), paths: pathsIn, buildIndex: () => {} }
  const env = { CLAUDE_CONFIG_DIR: cfg, CLAUDE_PLUGIN_ROOT: '/plugin' }
  const input = { session_id: 'me', transcript_path: own, cwd: '/w', tool_name: 'Agent', tool_input: call }
  const reason = (data) => {
    indexed({ cfg, data, days: 0, now: Date.now() })
    return JSON.parse(handle('agent', input, data, env, deps)).hookSpecificOutput.permissionDecisionReason
  }
  assert.match(reason(join(cfg, 'plugins', 'data', 'dispatch-localix-lab')), /run `dispatch wake a9`/)
  const other = join(cfg, 'plugins', 'data', 'dispatch-inline')
  assert.match(reason(other), new RegExp(`run \`dispatch --data "${other}" wake a9\``))
})
