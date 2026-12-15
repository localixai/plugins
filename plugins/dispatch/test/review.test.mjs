// The cases an independent review of the first version found untested (2026-12-13).
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmdirSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { decide } from '../lib/autoroute.mjs'
import { indexed } from '../lib/cli/context.mjs'
import { cmdStart } from '../lib/cli/tasks.mjs'
import { cmdWake } from '../lib/cli/wake.mjs'
import { buildIndex, handle } from '../lib/hooks.mjs'
import { refresh } from '../lib/index.mjs'
import { sessionDir } from '../lib/paths.mjs'
import { loadSettings } from '../lib/settings.mjs'
import { busyOf, readState, updateState } from '../lib/state.mjs'
import { human, said, tmp, writeSession } from './helpers.mjs'

const STATE = fileURLToPath(new URL('../lib/state.mjs', import.meta.url))

test('a lock left by a killed process is taken over', () => {
  const data = tmp()
  const dir = sessionDir(data, 's')
  mkdirSync(join(dir, 'lock'), { recursive: true })
  const old = new Date(Date.now() - 60e3)
  utimesSync(join(dir, 'lock'), old, old)
  updateState(data, 's', (st) => {
    st.seq = 7
  })
  assert.equal(readState(data, 's').seq, 7)
  assert.equal(existsSync(join(dir, 'lock')), false)
})

test('two processes writing one state at once lose no change', async () => {
  const data = tmp()
  const code = `import { updateState } from ${JSON.stringify(STATE)}; for (let i = 0; i < 40; i++) updateState(${JSON.stringify(data)}, 's', (s) => { s.seq++ })`
  const run = () => new Promise((done) => spawn('node', ['--input-type=module', '-e', code], { stdio: 'ignore' }).on('close', done))
  const codes = await Promise.all([run(), run(), run()])
  assert.deepEqual(codes, [0, 0, 0])
  assert.equal(readState(data, 's').seq, 120)
})

test('a worker whose stop never came is not busy for good', () => {
  const now = Date.now()
  const state = { workers: { gone: { busy: true, since: now - 5000 }, done: { busy: true, since: now - 5000 }, again: { busy: true, since: now }, hooksOnly: { busy: true, since: now } } }
  const subs = [
    { id: 'done', finished: true, mtime: now - 1000 },
    { id: 'again', finished: true, mtime: now - 1000 },
    { id: 'unseen', finished: false, mtime: now },
  ]
  // `gone` has no meta file, `done` finished after it started, `again` started after it finished.
  assert.deepEqual([...busyOf(state, subs)].sort(), ['again', 'unseen'])
  assert.deepEqual([...busyOf(state, null)].sort(), ['again', 'done', 'gone', 'hooksOnly'], 'unknown subagents: the hooks alone')
})

test('the limit never holds a search, plan, review or fork', () => {
  for (const t of ['Explore', 'Plan', 'rules-reviewer', 'fork'])
    assert.equal(decide({ input: { subagent_type: t, prompt: 'x' }, inSubagent: false, state: { passed: [] }, candidates: [], busy: new Set(['a', 'b']), cmd: 'D', max: 2 }).decision, 'allow', t)
})

test('one background index build at a time', () => {
  const data = tmp()
  const root = tmp() // no scripts/dispatch.mjs here: the child exits at once, the marker stays
  assert.equal(buildIndex(root, data), true)
  assert.equal(buildIndex(root, data), false)
  const old = new Date(Date.now() - 11 * 60e3)
  utimesSync(join(data, 'index.building'), old, old)
  assert.equal(buildIndex(root, data), true, 'a marker left by a dead build is replaced')
})

test('a task started after its foreground agent stopped is reported at once', () => {
  const data = tmp()
  const added = Date.now() - 10000
  updateState(data, 's', (st) => {
    st.tasks.push({ id: 't1', text: 'x', priority: 2, files: [], route: '', state: 'queued', worker: '', seq: 1, added })
    st.tasks.push({ id: 't2', text: 'y', priority: 2, files: [], route: '', state: 'queued', worker: '', seq: 2, added })
    st.tasks.push({ id: 't3', text: 'z', priority: 2, files: [], route: 'woken', state: 'queued', worker: '', seq: 3, added })
    st.workers = {
      fg: { busy: false, since: added + 5000, started: added + 1000, stopped: added + 5000 },
      old: { busy: false, since: added - 5000, started: added - 9000, stopped: added - 5000 },
      // Busy when t3 was queued for it, stopped after: woken by SendMessage, its new start not seen yet.
      woken: { busy: false, since: added + 3000, started: added - 9000, stopped: added + 3000 },
    }
  })
  const ctx = { sid: 's', data, now: Date.now(), settings: loadSettings({}, tmp()) }
  cmdStart(ctx, { _: ['t1', 'fg'] }, () => {})
  cmdStart(ctx, { _: ['t2', 'old'] }, () => {})
  cmdStart(ctx, { _: ['t3', 'woken'] }, () => {})
  const [t1, t2, t3] = readState(data, 's').tasks
  assert.equal(t1.state, 'reported')
  assert.equal(t2.state, 'running', 'an agent idle from earlier work starts it now')
  assert.equal(t3.state, 'running', "a stop from before the task's own start is not its report")
})

test('after a resume, a subagent killed with the process before is not busy', () => {
  const data = tmp()
  const before = Date.now() - 60e3
  updateState(data, 's', (st) => {
    st.workers = { killed: { busy: true, since: before, started: before } }
  })
  const subs = [
    { id: 'killed', finished: false, mtime: before },
    { id: 'unseen', finished: false, mtime: before },
  ]
  assert.deepEqual([...busyOf(readState(data, 's'), subs)].sort(), ['killed', 'unseen'])
  handle('session', { session_id: 's', source: 'resume' }, data)
  const st = readState(data, 's')
  assert.ok(st.resumed > before)
  assert.deepEqual([...busyOf(st, subs)], [])
  handle('start', { session_id: 's', agent_id: 'killed', agent_type: 'general-purpose' }, data)
  assert.deepEqual([...busyOf(readState(data, 's'), [{ ...subs[0], mtime: Date.now() }])], ['killed'], 'woken again, it is busy again')
  // A compaction is the same process: nothing is forgotten.
  const other = tmp()
  handle('session', { session_id: 's', source: 'compact' }, other)
  assert.equal(readState(other, 's').resumed, undefined)
})

test('a lock held past its time and taken over: the late unlock is quiet, the state saved', () => {
  const data = tmp()
  const out = updateState(data, 's', (st) => {
    st.seq = 7
    // Another process takes the lock over while this one still holds it.
    rmdirSync(join(sessionDir(data, 's'), 'lock'))
    return 'ok'
  })
  assert.equal(out, 'ok')
  assert.equal(readState(data, 's').seq, 7)
})

test('a narrow search period does not delete queues', () => {
  const cfg = tmp()
  const data = tmp()
  updateState(data, 'idle', (st) => {
    st.seq = 1
  })
  const two = new Date(Date.now() - 2 * 864e5)
  utimesSync(join(sessionDir(data, 'idle'), 'state.json'), two, two)
  indexed({ cfg, data, days: 1, now: Date.now() })
  assert.equal(readState(data, 'idle').seq, 1)
})

test('over its budget the refresh reads nothing', () => {
  const cfg = tmp()
  const data = tmp()
  writeSession(cfg, '-w', 's', [human('x'.repeat(500)), said('ok')])
  assert.equal(refresh(cfg, data, { maxBytes: 10 }), null)
  assert.equal(refresh(cfg, data, { maxBytes: 1e6 }).length, 1)
})

test('wake --bg forks the past session, so its transcript is not written', () => {
  const cfg = tmp()
  const data = tmp()
  writeSession(cfg, '-w', 'me', [human('lead'), said('ok')])
  writeSession(cfg, '-w', 'past', [human('old work'), said('ok'), said('done')])
  let argv = null
  const ctx = { cfg, sid: 'me', data, days: 0, now: Date.now(), ownSubs: join(cfg, 'projects', '-w', 'me', 'subagents'), settings: loadSettings({}, cfg) }
  process.env.DISPATCH_LIVE = '[]'
  cmdWake(ctx, { _: ['past'], bg: 'go on' }, () => {}, (_cmd, a) => {
    argv = a
    return 'started'
  })
  delete process.env.DISPATCH_LIVE
  assert.deepEqual(argv, ['--bg', '--resume', 'past', '--fork-session', 'go on'])
})

test('with the running sessions unknown, wake will not copy a transcript at work minutes ago', () => {
  const cfg = tmp()
  const data = tmp()
  writeSession(cfg, '-w', 'me', [human('lead'), said('ok')])
  writeSession(cfg, '-w', 'past', [human('old work'), said('ok'), said('done', [], { min: 2 })])
  const ctx = (now) => ({ cfg, sid: 'me', data, days: 0, now, ownSubs: join(cfg, 'projects', '-w', 'me', 'subagents'), settings: loadSettings({}, cfg) })
  const recent = Date.UTC(2026, 11, 1, 10, 7) // five minutes after its last row
  process.env.DISPATCH_LIVE = 'not a list'
  try {
    assert.throws(() => cmdWake(ctx(recent), { _: ['past'] }, () => {}), /live sessions unknown.*was at work 5m ago.*--force/)
    const said = []
    cmdWake(ctx(recent), { _: ['past'], force: true }, (l) => said.push(l))
    assert.match(said[0], /adopted session past/)
    const later = []
    cmdWake(ctx(recent + 864e5), { _: ['past'] }, (l) => later.push(l))
    assert.match(later[0], /already adopted here/, 'a day later it is not refused')
  } finally {
    delete process.env.DISPATCH_LIVE
  }
})
